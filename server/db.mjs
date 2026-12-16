import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/*
 * Lapisan database OperBuku.
 *
 * Dua driver dengan antarmuka yang sama (semua method async):
 *   - TiDB Cloud (MySQL-compatible) lewat `mysql2` + TLS  -> dipakai bila TIDB_HOST diisi.
 *   - SQLite lokal (`node:sqlite`)                          -> untuk test (":memory:") dan dev tanpa kredensial.
 *
 * Pemakaian: const row = await db.prepare("SELECT ... WHERE id = ?").get(id);
 *            await db.prepare("UPDATE ...").run(a, b);   // -> { changes, lastInsertRowid }
 */

const DEFAULT_SQLITE_PATH = process.env.VERCEL
  ? "/tmp/operbuku.sqlite"
  : path.resolve(process.cwd(), "server/data/operbuku.sqlite");

export function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

/* ------------------------------------------------------------------ */
/* Skema                                                               */
/* ------------------------------------------------------------------ */

const SQLITE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'mahasiswa',
    is_community INTEGER NOT NULL DEFAULT 0,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL DEFAULT '',
    campus TEXT NOT NULL DEFAULT '',
    faculty TEXT NOT NULL DEFAULT '',
    whatsapp TEXT NOT NULL DEFAULT '',
    profile_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    course TEXT NOT NULL,
    course_code TEXT NOT NULL,
    faculty TEXT NOT NULL,
    campus TEXT NOT NULL,
    semester TEXT NOT NULL,
    distribution TEXT NOT NULL,
    price INTEGER NOT NULL DEFAULT 0,
    condition INTEGER NOT NULL,
    condition_note TEXT NOT NULL,
    meeting_point TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    image_url TEXT NOT NULL,
    availability TEXT NOT NULL DEFAULT 'Tersedia',
    tags_json TEXT NOT NULL DEFAULT '[]',
    is_new INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_listings (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, listing_id)
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`;

// Sama persis dengan SQL yang dijalankan di TiDB SQL Editor (IF NOT EXISTS -> aman dijalankan ulang).
const MYSQL_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'mahasiswa',
    is_community TINYINT(1) NOT NULL DEFAULT 0,
    is_blocked TINYINT(1) NOT NULL DEFAULT 0,
    name VARCHAR(100) NOT NULL DEFAULT '',
    campus VARCHAR(100) NOT NULL DEFAULT '',
    faculty VARCHAR(100) NOT NULL DEFAULT '',
    whatsapp VARCHAR(20) NOT NULL DEFAULT '',
    profile_completed TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(32) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(128) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    created_at VARCHAR(32) NOT NULL,
    expires_at VARCHAR(32) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS listings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT NULL,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(255) NOT NULL,
    course VARCHAR(255) NOT NULL,
    course_code VARCHAR(30) NOT NULL,
    faculty VARCHAR(100) NOT NULL,
    campus VARCHAR(100) NOT NULL,
    semester VARCHAR(30) NOT NULL,
    distribution VARCHAR(20) NOT NULL,
    price INT NOT NULL DEFAULT 0,
    \`condition\` INT NOT NULL,
    condition_note TEXT NOT NULL,
    meeting_point VARCHAR(255) NOT NULL,
    owner_name VARCHAR(100) NOT NULL,
    whatsapp VARCHAR(20) NOT NULL,
    image_url TEXT NOT NULL,
    availability VARCHAR(20) NOT NULL DEFAULT 'Tersedia',
    tags_json TEXT NOT NULL,
    is_new TINYINT(1) NOT NULL DEFAULT 1,
    created_at VARCHAR(32) NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS saved_listings (
    user_id BIGINT NOT NULL,
    listing_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, listing_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    listing_id BIGINT NOT NULL,
    reporter_id BIGINT NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    admin_note VARCHAR(1000) NOT NULL DEFAULT '',
    created_at VARCHAR(32) NOT NULL,
    FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
    FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    message TEXT NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(32) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`
];

/* ------------------------------------------------------------------ */
/* Driver SQLite (lokal / test)                                        */
/* ------------------------------------------------------------------ */

async function openSqlite(dbPath) {
  const { DatabaseSync } = await import("node:sqlite");
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec("PRAGMA foreign_keys = ON;");
  raw.exec(SQLITE_SCHEMA);

  return {
    dialect: "sqlite",
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        async get(...params) { return stmt.get(...params); },
        async all(...params) { return stmt.all(...params); },
        async run(...params) {
          const result = stmt.run(...params);
          return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
        }
      };
    },
    async close() { raw.close(); }
  };
}

/* ------------------------------------------------------------------ */
/* Driver TiDB / MySQL (produksi)                                      */
/* ------------------------------------------------------------------ */

function readTidbConfig() {
  const required = ["TIDB_HOST", "TIDB_USER", "TIDB_PASSWORD"];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Konfigurasi TiDB belum lengkap. Isi environment variable: ${missing.join(", ")}.`);
  }
  return {
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || "operbuku"
  };
}

async function openTidb() {
  const config = readTidbConfig();
  const { default: mysql } = await import("mysql2/promise");

  const pool = mysql.createPool({
    ...config,
    // TiDB Cloud mewajibkan koneksi terenkripsi (TLS). Sertifikatnya dari CA publik,
    // jadi cukup CA bawaan Node; sertifikat tetap diverifikasi (rejectUnauthorized: true).
    ssl: process.env.TIDB_SSL === "false" ? undefined : { minVersion: "TLSv1.2", rejectUnauthorized: true },
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: Number(process.env.TIDB_POOL_SIZE || 5),
    enableKeepAlive: true,
    connectTimeout: 10000
  });

  try {
    await pool.query("SELECT 1");
  } catch (error) {
    await pool.end().catch(() => {});
    throw new Error(`Tidak dapat terhubung ke TiDB (${config.host}:${config.port}): ${error.message}`);
  }

  const db = {
    dialect: "mysql",
    prepare(sql) {
      return {
        async get(...params) {
          const [rows] = await pool.query(sql, params);
          return rows[0];
        },
        async all(...params) {
          const [rows] = await pool.query(sql, params);
          return rows;
        },
        async run(...params) {
          const [result] = await pool.query(sql, params);
          return { changes: result.affectedRows, lastInsertRowid: Number(result.insertId) };
        }
      };
    },
    async close() { await pool.end(); }
  };

  for (const statement of MYSQL_SCHEMA) {
    await pool.query(statement);
  }
  return db;
}

/* ------------------------------------------------------------------ */
/* Titik masuk                                                         */
/* ------------------------------------------------------------------ */

/**
 * createDatabase()            -> TiDB bila TIDB_HOST diisi; selain itu SQLite lokal (kecuali di Vercel -> error).
 * createDatabase(":memory:")  -> SQLite in-memory (dipakai test).
 */
export async function createDatabase(dbPath) {
  let db;
  if (dbPath !== undefined) {
    db = await openSqlite(dbPath);
  } else if (process.env.TIDB_HOST) {
    db = await openTidb();
    console.log(`[db] Terhubung ke TiDB ${process.env.TIDB_HOST} (database: ${process.env.TIDB_DATABASE || "operbuku"})`);
  } else if (process.env.VERCEL) {
    throw new Error("TIDB_HOST belum diatur di Vercel. Isi environment variable TiDB lalu deploy ulang.");
  } else {
    db = await openSqlite(DEFAULT_SQLITE_PATH);
    console.log(`[db] TIDB_HOST kosong -> memakai SQLite lokal: ${DEFAULT_SQLITE_PATH}`);
  }

  if (process.env.SEED_DEMO_DATA !== "false") {
    try {
      await seedInitialData(db);
    } catch (error) {
      // Dua instance serverless yang start bersamaan bisa saling bentrok saat seed; abaikan duplikat.
      if (error?.code !== "ER_DUP_ENTRY") throw error;
    }
  }
  return db;
}

async function seedInitialData(db) {
  const countRow = await db.prepare("SELECT COUNT(*) AS count FROM users").get();
  if (Number(countRow.count) > 0) return;

  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (
      email, password_hash, role, is_community, is_blocked,
      name, campus, faculty, whatsapp, profile_completed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nadiaId = (await insertUser.run(
    "nadia@std.itb.ac.id",
    hashPassword("mahasiswa123"),
    "mahasiswa",
    0,
    0,
    "Nadia P.",
    "ITB · Ganesha",
    "Informatika",
    "6281234567890",
    1,
    now
  )).lastInsertRowid;

  const dimasId = (await insertUser.run(
    "dimas@std.itb.ac.id",
    hashPassword("mahasiswa123"),
    "mahasiswa",
    0,
    0,
    "Dimas R.",
    "ITB · Ganesha",
    "Matematika",
    "6289876543210",
    1,
    now
  )).lastInsertRowid;

  const alyaId = (await insertUser.run(
    "alya@mail.unpad.ac.id",
    hashPassword("mahasiswa123"),
    "mahasiswa",
    0,
    0,
    "Alya S.",
    "Universitas Padjadjaran",
    "Kimia",
    "6281122334455",
    1,
    now
  )).lastInsertRowid;

  const hmifId = (await insertUser.run(
    "hmif@std.itb.ac.id",
    hashPassword("komunitas123"),
    "mahasiswa",
    1,
    0,
    "Bank Modul HMIF",
    "ITB · Ganesha",
    "Informatika",
    "6281355577788",
    1,
    now
  )).lastInsertRowid;

  const rafiId = (await insertUser.run(
    "rafi@mail.unpad.ac.id",
    hashPassword("mahasiswa123"),
    "mahasiswa",
    0,
    0,
    "Rafi A.",
    "Universitas Padjadjaran",
    "Ekonomi dan Bisnis",
    "6282233344455",
    1,
    now
  )).lastInsertRowid;

  const sintaId = (await insertUser.run(
    "sinta@std.itb.ac.id",
    hashPassword("mahasiswa123"),
    "mahasiswa",
    0,
    0,
    "Sinta M.",
    "ITB · Ganesha",
    "Fisika",
    "6281555667788",
    1,
    now
  )).lastInsertRowid;

  await insertUser.run(
    "admin@operbuku.id",
    hashPassword("admin123"),
    "admin",
    0,
    0,
    "Admin OperBuku",
    "ITB · Ganesha",
    "Informatika",
    "6281100001111",
    1,
    now
  );

  const insertListing = db.prepare(`
    INSERT INTO listings (
      owner_id, title, author, course, course_code, faculty, campus, semester,
      distribution, price, \`condition\`, condition_note, meeting_point, owner_name,
      whatsapp, image_url, availability, tags_json, is_new, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const starterListings = [
    [
      nadiaId, "Algoritma & Pemrograman", "Rinaldi Munir", "Algoritma dan Pemrograman",
      "IF2211", "Informatika", "ITB · Ganesha", "Semester 2", "Beli murah", 35000, 8,
      "Sampul masih bagus, ada beberapa stabilo di bab 3 dan 5. Isi lengkap.",
      "Perpustakaan Pusat ITB", "Nadia P.", "6281234567890",
      "https://images.unsplash.com/photo-1532012197267-da84d127e765?auto=format&fit=crop&w=720&q=85",
      "Tersedia", JSON.stringify(["Buku teks", "Edisi 3"]), 0
    ],
    [
      dimasId, "Diktat Kalkulus II", "Tim Dosen Matematika", "Kalkulus II",
      "MA2121", "Matematika", "ITB · Ganesha", "Semester 2", "Hibah", 0, 7,
      "Diktat cetak dosen, jilid masih utuh. Ada coretan pensil tipis di beberapa halaman.",
      "Kantin CC Barat", "Dimas R.", "6289876543210",
      "https://images.unsplash.com/photo-1543002588-bfa74002ed7e?auto=format&fit=crop&w=720&q=85",
      "Tersedia", JSON.stringify(["Diktat lokal", "Non-ISBN"]), 0
    ],
    [
      alyaId, "Kimia Organik Dasar", "Fessenden & Fessenden", "Kimia Organik",
      "KI201", "Kimia", "Universitas Padjadjaran", "Semester 3", "Barter", 0, 9,
      "Kondisi sangat baik, tanpa coretan. Bersedia tukar dengan buku Biokimia.",
      "Lobi Fakultas MIPA", "Alya S.", "6281122334455",
      "https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=720&q=85",
      "Tersedia", JSON.stringify(["Buku teks", "Barter fleksibel"]), 0
    ],
    [
      hmifId, "Modul Praktikum Basis Data", "Laboratorium Informatika", "Basis Data",
      "IF2240", "Informatika", "ITB · Ganesha", "Semester 4", "Beli murah", 12000, 6,
      "Modul fotokopi, beberapa halaman diberi tanda stabilo. Tidak ada halaman hilang.",
      "Selasar Labtek V", "Bank Modul HMIF", "6281355577788",
      "https://images.unsplash.com/photo-1516979187457-637abb4f9353?auto=format&fit=crop&w=720&q=85",
      "Tersedia", JSON.stringify(["Modul praktikum", "Non-ISBN"]), 0
    ],
    [
      rafiId, "Pengantar Ekonomi Mikro", "Sadono Sukirno", "Ekonomi Mikro",
      "EKO110", "Ekonomi dan Bisnis", "Universitas Padjadjaran", "Semester 1", "Beli murah", 28000, 8,
      "Sampul ada sedikit bekas pemakaian, halaman bersih dan lengkap.",
      "Perpustakaan Unpad Jatinangor", "Rafi A.", "6282233344455",
      "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=720&q=85",
      "Dipesan", JSON.stringify(["Buku teks", "Edisi 4"]), 0
    ],
    [
      sintaId, "Fisika Dasar: Mekanika", "Halliday, Resnick, Walker", "Fisika Dasar I",
      "FI1101", "Fisika", "ITB · Ganesha", "Semester 1", "Hibah", 0, 7,
      "Edisi lama tapi materi masih relevan. Catatan kuliah ada di halaman belakang.",
      "Taman GKU Timur", "Sinta M.", "6281555667788",
      "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=720&q=85",
      "Tersedia", JSON.stringify(["Buku teks", "Edisi 5"]), 0
    ]
  ];

  for (const row of starterListings) {
    await insertListing.run(...row, now);
  }
}
