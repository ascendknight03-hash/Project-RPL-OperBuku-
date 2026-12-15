import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DEFAULT_DB_PATH = path.resolve(process.cwd(), "server/data/operbuku.sqlite");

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

export function createDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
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
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db) {
  const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (userCount > 0) return;

  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (
      email, password_hash, role, is_community, is_blocked,
      name, campus, faculty, whatsapp, profile_completed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nadiaId = insertUser.run(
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
  ).lastInsertRowid;

  const dimasId = insertUser.run(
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
  ).lastInsertRowid;

  const alyaId = insertUser.run(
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
  ).lastInsertRowid;

  const hmifId = insertUser.run(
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
  ).lastInsertRowid;

  const rafiId = insertUser.run(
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
  ).lastInsertRowid;

  const sintaId = insertUser.run(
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
  ).lastInsertRowid;

  insertUser.run(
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
      distribution, price, condition, condition_note, meeting_point, owner_name,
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
    insertListing.run(...row, now);
  }
}
