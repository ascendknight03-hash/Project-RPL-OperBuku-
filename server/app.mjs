import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hashPassword, verifyPassword } from "./db.mjs";
import {
  DISTRIBUTIONS,
  SEMESTERS,
  isCampusEmail,
  normalizeEmail,
  normalizeListingPrice,
  normalizeWhatsapp,
  validateOwnerStatusTransition
} from "./validation.mjs";

const SESSION_COOKIE = "operbuku_session";
const SESSION_DAYS = 7;

function parseCookies(headerValue) {
  const cookies = {};
  if (!headerValue) return cookies;
  for (const part of headerValue.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function formatUser(row) {
  if (!row) return null;
  return {
    Id: row.id,
    Email: row.email,
    Role: row.role,
    IsCommunity: Boolean(row.is_community),
    IsBlocked: Boolean(row.is_blocked),
    Name: row.name,
    Campus: row.campus,
    Faculty: row.faculty,
    Whatsapp: row.whatsapp,
    ProfileCompleted: Boolean(row.profile_completed),
    IsCampusEmail: isCampusEmail(row.email)
  };
}

function formatListing(row, includeWhatsapp) {
  let tags = [];
  try {
    const parsed = JSON.parse(row.tags_json || "[]");
    if (Array.isArray(parsed)) tags = parsed;
  } catch {
    tags = [];
  }
  return {
    Id: row.id,
    OwnerId: row.owner_id,
    Title: row.title,
    Author: row.author,
    Course: row.course,
    CourseCode: row.course_code,
    Faculty: row.faculty,
    Campus: row.campus,
    Semester: row.semester,
    Distribution: row.distribution,
    Price: row.price,
    Condition: row.condition,
    ConditionNote: row.condition_note,
    MeetingPoint: row.meeting_point,
    Owner: row.owner_name,
    OwnerIsCommunity: Boolean(row.owner_is_community),
    Whatsapp: includeWhatsapp ? row.whatsapp : "",
    WhatsappHidden: !includeWhatsapp,
    Image: row.image_url,
    Availability: row.availability,
    Tags: tags,
    IsNew: Boolean(row.is_new)
  };
}

function parseAndValidateListingInput(body, authUser) {
  const title = String(body.Title || "").trim();
  const author = String(body.Author || "").trim();
  const course = String(body.Course || "").trim();
  const courseCode = String(body.CourseCode || "").trim().toUpperCase();
  const faculty = String(body.Faculty || authUser.faculty).trim();
  const campus = String(body.Campus || authUser.campus).trim();
  const semester = String(body.Semester || "").trim();
  const distribution = String(body.Distribution || "").trim();
  const condition = Number(body.Condition);
  const conditionNote = String(body.ConditionNote || "").trim();
  const meetingPoint = String(body.MeetingPoint || "").trim();
  const ownerName = String(body.Owner || authUser.name).trim();

  if (!title || !author || !course || !courseCode || !faculty || !campus || !conditionNote || !meetingPoint || !ownerName) {
    throw new Error("Semua kolom bahan ajar wajib diisi.");
  }
  if (!SEMESTERS.includes(semester)) {
    throw new Error("Semester sasaran tidak valid.");
  }
  if (!DISTRIBUTIONS.includes(distribution)) {
    throw new Error("Skema distribusi tidak valid.");
  }
  if (!Number.isInteger(condition) || condition < 1 || condition > 10) {
    throw new Error("Kondisi fisik harus bernilai antara 1 sampai 10.");
  }

  const price = normalizeListingPrice(distribution, body.Price);
  const whatsapp = normalizeWhatsapp(body.Whatsapp || authUser.whatsapp);
  const image = String(body.Image || "").trim() ||
    "https://images.unsplash.com/photo-1532012197267-da84d127e765?auto=format&fit=crop&w=720&q=85";

  return {
    title, author, course, courseCode, faculty, campus, semester,
    distribution, price, condition, conditionNote, meetingPoint,
    ownerName, whatsapp, image
  };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      return req.body;
    }
    const rawText = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
    if (!rawText.trim()) return {};
    try {
      return JSON.parse(rawText);
    } catch {
      throw new Error("Format JSON tidak valid.");
    }
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error("Ukuran payload terlalu besar.");
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Format JSON tidak valid.");
  }
}

const DEFAULT_UPLOADS_DIR = process.env.VERCEL
  ? "/tmp/operbuku-uploads"
  : path.resolve(process.cwd(), "server/uploads");

export function createApp({ db, uploadsDir = DEFAULT_UPLOADS_DIR }) {
  fs.mkdirSync(uploadsDir, { recursive: true });

  function getSessionToken(req) {
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim();
    }
    const cookies = parseCookies(req.headers.cookie);
    return cookies[SESSION_COOKIE] || "";
  }

  async function getAuthUser(req) {
    const token = getSessionToken(req);
    if (!token) return null;
    const row = await db.prepare(`
      SELECT u.*
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `).get(token, new Date().toISOString());
    if (!row || row.is_blocked) return null;
    return row;
  }

  async function createSession(userId, req) {
    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await db.prepare(`
      INSERT INTO sessions (token, user_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(token, userId, now.toISOString(), expires.toISOString());
    const isHttps = req?.headers?.["x-forwarded-proto"] === "https";
    const secureFlag = isHttps ? "; Secure" : "";
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secureFlag}`;
    return { token, cookie };
  }

  return async function handleRequest(req, res) {
    const url = new URL(req.url || "/", "http://localhost");
    const pathname = url.pathname;
    const method = (req.method || "GET").toUpperCase();

    try {
      if (method === "GET" && pathname === "/api/health") {
        return sendJson(res, 200, { ok: true });
      }

      if (method === "GET" && pathname.startsWith("/uploads/")) {
        const fileName = path.basename(pathname);
        const filePath = path.join(uploadsDir, fileName);
        if (!filePath.startsWith(uploadsDir) || !fs.existsSync(filePath)) {
          return sendJson(res, 404, { error: "Berkas tidak ditemukan." });
        }
        const ext = path.extname(fileName).toLowerCase();
        const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
        res.writeHead(200, { "Content-Type": mime });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      if (method === "POST" && pathname === "/api/auth/register") {
        const body = await readJsonBody(req);
        const email = normalizeEmail(body.email);
        const password = String(body.password || "");
        if (password.length < 6) {
          return sendJson(res, 400, { error: "Kata sandi minimal 6 karakter." });
        }
        const existing = await db.prepare("SELECT id FROM users WHERE email = ?").get(email);
        if (existing) {
          return sendJson(res, 409, { error: "Email sudah terdaftar. Silakan masuk." });
        }

        const now = new Date().toISOString();
        const result = await db.prepare(`
          INSERT INTO users (email, password_hash, role, created_at)
          VALUES (?, ?, 'mahasiswa', ?)
        `).run(email, hashPassword(password), now);

        const userRow = await db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
        const session = await createSession(userRow.id, req);
        return sendJson(
          res,
          201,
          { user: formatUser(userRow), token: session.token },
          { "Set-Cookie": session.cookie }
        );
      }

      if (method === "POST" && pathname === "/api/auth/login") {
        const body = await readJsonBody(req);
        const email = normalizeEmail(body.email);
        const password = String(body.password || "");
        const userRow = await db.prepare("SELECT * FROM users WHERE email = ?").get(email);
        if (!userRow || !verifyPassword(password, userRow.password_hash)) {
          return sendJson(res, 401, { error: "Email atau kata sandi tidak sesuai." });
        }
        if (userRow.is_blocked) {
          return sendJson(res, 403, { error: "Akun kamu sedang diblokir oleh Admin OperBuku." });
        }

        const session = await createSession(userRow.id, req);
        return sendJson(
          res,
          200,
          { user: formatUser(userRow), token: session.token },
          { "Set-Cookie": session.cookie }
        );
      }

      if (method === "POST" && pathname === "/api/auth/logout") {
        const token = getSessionToken(req);
        if (token) {
          await db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
        }
        return sendJson(
          res,
          200,
          { ok: true },
          { "Set-Cookie": `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` }
        );
      }

      if (method === "GET" && pathname === "/api/auth/me") {
        const user = await getAuthUser(req);
        return sendJson(res, 200, { user: formatUser(user) });
      }

      if (method === "PUT" && pathname === "/api/auth/profile") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        const body = await readJsonBody(req);
        const name = String(body.name || "").trim();
        const campus = String(body.campus || "").trim();
        const faculty = String(body.faculty || "").trim();
        if (!name || !campus || !faculty) {
          return sendJson(res, 400, { error: "Nama, kampus, dan jurusan wajib diisi." });
        }
        const whatsapp = normalizeWhatsapp(body.whatsapp);
        await db.prepare(`
          UPDATE users
          SET name = ?, campus = ?, faculty = ?, whatsapp = ?, profile_completed = 1
          WHERE id = ?
        `).run(name, campus, faculty, whatsapp, authUser.id);
        const updated = await db.prepare("SELECT * FROM users WHERE id = ?").get(authUser.id);
        return sendJson(res, 200, { user: formatUser(updated) });
      }

      if (method === "GET" && pathname === "/api/listings") {
        const authUser = await getAuthUser(req);
        const includeWhatsapp = Boolean(authUser);
        const rows = await db.prepare(`
          SELECT l.*, COALESCE(u.is_community, 0) AS owner_is_community
          FROM listings l
          LEFT JOIN users u ON u.id = l.owner_id
          WHERE l.availability != 'Dicabut'
          ORDER BY l.id DESC
        `).all();
        return sendJson(res, 200, {
          listings: rows.map((row) => formatListing(row, includeWhatsapp))
        });
      }

      if (method === "POST" && pathname === "/api/uploads") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk mengunggah foto." });
        }
        const body = await readJsonBody(req, 5 * 1024 * 1024);
        const dataUrl = String(body.dataUrl || "");
        const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          return sendJson(res, 400, { error: "Format foto harus JPG, PNG, atau WEBP." });
        }
        const ext = match[1] === "jpeg" || match[1] === "jpg" ? "jpg" : match[1];
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
          return sendJson(res, 400, { error: "Ukuran foto maksimal 3 MB." });
        }
        const fileName = `${crypto.randomUUID()}.${ext}`;
        fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
        return sendJson(res, 201, { imageUrl: `/uploads/${fileName}` });
      }

      if (method === "GET" && pathname === "/api/my-listings") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk melihat dashboard." });
        }
        const rows = await db.prepare(`
          SELECT l.*, COALESCE(u.is_community, 0) AS owner_is_community
          FROM listings l
          LEFT JOIN users u ON u.id = l.owner_id
          WHERE l.owner_id = ? AND l.availability != 'Dicabut'
          ORDER BY l.id DESC
        `).all(authUser.id);
        return sendJson(res, 200, {
          listings: rows.map((row) => formatListing(row, true))
        });
      }

      if (method === "POST" && pathname === "/api/listings") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu untuk menitipkan buku." });
        }
        if (!authUser.profile_completed) {
          return sendJson(res, 403, { error: "Lengkapi profil mahasiswa terlebih dahulu sebelum menerbitkan listing." });
        }
        const body = await readJsonBody(req);
        const input = parseAndValidateListingInput(body, authUser);
        const now = new Date().toISOString();

        const result = await db.prepare(`
          INSERT INTO listings (
            owner_id, title, author, course, course_code, faculty, campus, semester,
            distribution, price, \`condition\`, condition_note, meeting_point, owner_name,
            whatsapp, image_url, availability, tags_json, is_new, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tersedia', ?, 1, ?)
        `).run(
          authUser.id, input.title, input.author, input.course, input.courseCode, input.faculty, input.campus, input.semester,
          input.distribution, input.price, input.condition, input.conditionNote, input.meetingPoint, input.ownerName,
          input.whatsapp, input.image, JSON.stringify(["Baru ditambahkan"]), now
        );

        const row = await db.prepare(`
          SELECT l.*, COALESCE(u.is_community, 0) AS owner_is_community
          FROM listings l
          LEFT JOIN users u ON u.id = l.owner_id
          WHERE l.id = ?
        `).get(result.lastInsertRowid);

        return sendJson(res, 201, { listing: formatListing(row, true) });
      }

      const editListingMatch = pathname.match(/^\/api\/listings\/(\d+)$/);
      if (method === "PUT" && editListingMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        const listingId = Number(editListingMatch[1]);
        const existing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(listingId);
        if (!existing || existing.availability === "Dicabut") {
          return sendJson(res, 404, { error: "Listing tidak ditemukan." });
        }
        if (existing.owner_id !== authUser.id) {
          return sendJson(res, 403, { error: "Kamu hanya dapat menyunting listing milikmu sendiri." });
        }
        const body = await readJsonBody(req);
        const input = parseAndValidateListingInput({ Image: existing.image_url, ...body }, authUser);
        await db.prepare(`
          UPDATE listings
          SET title = ?, author = ?, course = ?, course_code = ?, faculty = ?, campus = ?,
              semester = ?, distribution = ?, price = ?, \`condition\` = ?, condition_note = ?,
              meeting_point = ?, owner_name = ?, whatsapp = ?, image_url = ?
          WHERE id = ?
        `).run(
          input.title, input.author, input.course, input.courseCode, input.faculty, input.campus,
          input.semester, input.distribution, input.price, input.condition, input.conditionNote,
          input.meetingPoint, input.ownerName, input.whatsapp, input.image, listingId
        );
        const row = await db.prepare(`
          SELECT l.*, COALESCE(u.is_community, 0) AS owner_is_community
          FROM listings l
          LEFT JOIN users u ON u.id = l.owner_id
          WHERE l.id = ?
        `).get(listingId);
        return sendJson(res, 200, { listing: formatListing(row, true) });
      }

      const statusListingMatch = pathname.match(/^\/api\/listings\/(\d+)\/status$/);
      if (method === "PATCH" && statusListingMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        const listingId = Number(statusListingMatch[1]);
        const existing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(listingId);
        if (!existing || existing.availability === "Dicabut") {
          return sendJson(res, 404, { error: "Listing tidak ditemukan." });
        }
        if (existing.owner_id !== authUser.id) {
          return sendJson(res, 403, { error: "Kamu hanya dapat mengubah status listing milikmu sendiri." });
        }
        const body = await readJsonBody(req);
        const nextStatus = String(body.availability || "");
        validateOwnerStatusTransition(existing.availability, nextStatus);
        await db.prepare("UPDATE listings SET availability = ? WHERE id = ?").run(nextStatus, listingId);
        const row = await db.prepare(`
          SELECT l.*, COALESCE(u.is_community, 0) AS owner_is_community
          FROM listings l
          LEFT JOIN users u ON u.id = l.owner_id
          WHERE l.id = ?
        `).get(listingId);
        return sendJson(res, 200, { listing: formatListing(row, true) });
      }

      if (method === "DELETE" && editListingMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        const listingId = Number(editListingMatch[1]);
        const existing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(listingId);
        if (!existing || existing.availability === "Dicabut") {
          return sendJson(res, 404, { error: "Listing tidak ditemukan." });
        }
        if (existing.owner_id !== authUser.id) {
          return sendJson(res, 403, { error: "Kamu hanya dapat mencabut listing milikmu sendiri." });
        }
        await db.prepare("UPDATE listings SET availability = 'Dicabut' WHERE id = ?").run(listingId);
        return sendJson(res, 200, { ok: true, id: listingId });
      }

      if (method === "GET" && pathname === "/api/saved") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk melihat daftar simpanan." });
        }
        const rows = await db.prepare("SELECT listing_id FROM saved_listings WHERE user_id = ?").all(authUser.id);
        return sendJson(res, 200, { savedIds: rows.map((row) => row.listing_id) });
      }

      const toggleMatch = pathname.match(/^\/api\/saved\/(\d+)\/toggle$/);
      if (method === "POST" && toggleMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk menyimpan bahan ajar." });
        }
        const listingId = Number(toggleMatch[1]);
        const exists = await db.prepare("SELECT id FROM listings WHERE id = ? AND availability != 'Dicabut'").get(listingId);
        if (!exists) {
          return sendJson(res, 404, { error: "Listing tidak ditemukan." });
        }
        const saved = await db.prepare("SELECT 1 FROM saved_listings WHERE user_id = ? AND listing_id = ?")
          .get(authUser.id, listingId);
        if (saved) {
          await db.prepare("DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?")
            .run(authUser.id, listingId);
        } else {
          await db.prepare("INSERT INTO saved_listings (user_id, listing_id) VALUES (?, ?)")
            .run(authUser.id, listingId);
        }
        const rows = await db.prepare("SELECT listing_id FROM saved_listings WHERE user_id = ?").all(authUser.id);
        return sendJson(res, 200, { savedIds: rows.map((row) => row.listing_id) });
      }

      if (method === "POST" && pathname === "/api/reports") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk melaporkan listing." });
        }
        const body = await readJsonBody(req);
        const listingId = Number(body.listingId);
        const reason = String(body.reason || "").trim();
        if (!Number.isInteger(listingId) || reason.length < 5) {
          return sendJson(res, 400, { error: "Alasan laporan minimal 5 karakter." });
        }
        const listing = await db.prepare("SELECT * FROM listings WHERE id = ? AND availability != 'Dicabut'").get(listingId);
        if (!listing) {
          return sendJson(res, 404, { error: "Listing tidak ditemukan." });
        }
        if (listing.owner_id === authUser.id) {
          return sendJson(res, 400, { error: "Kamu tidak dapat melaporkan listing milikmu sendiri." });
        }
        const now = new Date().toISOString();
        const result = await db.prepare(`
          INSERT INTO reports (listing_id, reporter_id, reason, status, created_at)
          VALUES (?, ?, ?, 'pending', ?)
        `).run(listingId, authUser.id, reason, now);
        return sendJson(res, 201, {
          report: {
            Id: result.lastInsertRowid,
            ListingId: listingId,
            Reason: reason,
            Status: "pending",
            CreatedAt: now
          }
        });
      }

      if (method === "GET" && pathname === "/api/notifications") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk untuk melihat notifikasi." });
        }
        const rows = await db.prepare(`
          SELECT id, message, is_read, created_at
          FROM notifications
          WHERE user_id = ?
          ORDER BY id DESC
          LIMIT 30
        `).all(authUser.id);
        return sendJson(res, 200, {
          notifications: rows.map((row) => ({
            Id: row.id,
            Message: row.message,
            IsRead: Boolean(row.is_read),
            CreatedAt: row.created_at
          }))
        });
      }

      if (method === "POST" && pathname === "/api/notifications/read") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(authUser.id);
        return sendJson(res, 200, { ok: true });
      }

      if (method === "GET" && pathname === "/api/admin/reports") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        if (authUser.role !== "admin") {
          return sendJson(res, 403, { error: "Akses khusus Admin." });
        }
        const rows = await db.prepare(`
          SELECT
            r.id, r.listing_id, r.reason, r.status, r.admin_note, r.created_at,
            l.title AS listing_title, l.course_code AS listing_course_code, l.availability AS listing_availability,
            l.owner_id AS owner_id,
            owner.name AS owner_name, owner.email AS owner_email, owner.is_blocked AS owner_is_blocked,
            reporter.name AS reporter_name, reporter.email AS reporter_email
          FROM reports r
          JOIN listings l ON l.id = r.listing_id
          LEFT JOIN users owner ON owner.id = l.owner_id
          LEFT JOIN users reporter ON reporter.id = r.reporter_id
          ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.id DESC
        `).all();
        return sendJson(res, 200, {
          reports: rows.map((row) => ({
            Id: row.id,
            ListingId: row.listing_id,
            ListingTitle: row.listing_title,
            ListingCourseCode: row.listing_course_code,
            ListingAvailability: row.listing_availability,
            OwnerId: row.owner_id,
            OwnerName: row.owner_name || "Pemilik",
            OwnerEmail: row.owner_email || "-",
            OwnerIsBlocked: Boolean(row.owner_is_blocked),
            ReporterName: row.reporter_name || row.reporter_email || "Pelapor",
            Reason: row.reason,
            Status: row.status,
            AdminNote: row.admin_note,
            CreatedAt: row.created_at
          }))
        });
      }

      const resolveReportMatch = pathname.match(/^\/api\/admin\/reports\/(\d+)\/resolve$/);
      if (method === "POST" && resolveReportMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        if (authUser.role !== "admin") {
          return sendJson(res, 403, { error: "Akses khusus Admin." });
        }
        const reportId = Number(resolveReportMatch[1]);
        const report = await db.prepare(`
          SELECT r.*, l.title AS listing_title, l.owner_id AS owner_id
          FROM reports r
          JOIN listings l ON l.id = r.listing_id
          WHERE r.id = ?
        `).get(reportId);
        if (!report) {
          return sendJson(res, 404, { error: "Laporan tidak ditemukan." });
        }
        const body = await readJsonBody(req);
        const action = String(body.action || "");
        const adminNote = String(body.adminNote || "").trim() || "Ditindaklanjuti oleh Admin OperBuku.";
        const now = new Date().toISOString();

        if (action === "takedown" || action === "block_owner") {
          await db.prepare("UPDATE listings SET availability = 'Dicabut' WHERE id = ?").run(report.listing_id);
          await db.prepare("UPDATE reports SET status = 'resolved', admin_note = ? WHERE listing_id = ? AND status = 'pending'")
            .run(adminNote, report.listing_id);
          if (action === "block_owner" && report.owner_id) {
            await db.prepare("UPDATE users SET is_blocked = 1 WHERE id = ?").run(report.owner_id);
            await db.prepare("DELETE FROM sessions WHERE user_id = ?").run(report.owner_id);
          }
          if (report.owner_id) {
            const msg = action === "block_owner"
              ? `Akunmu diblokir dan listing "${report.listing_title}" diturunkan oleh Admin. Catatan: ${adminNote}`
              : `Listing "${report.listing_title}" diturunkan oleh Admin. Catatan: ${adminNote}`;
            await db.prepare("INSERT INTO notifications (user_id, message, is_read, created_at) VALUES (?, ?, 0, ?)")
              .run(report.owner_id, msg, now);
          }
          return sendJson(res, 200, { ok: true, status: "resolved" });
        }

        if (action === "dismiss") {
          await db.prepare("UPDATE reports SET status = 'dismissed', admin_note = ? WHERE id = ?")
            .run(adminNote, reportId);
          return sendJson(res, 200, { ok: true, status: "dismissed" });
        }

        return sendJson(res, 400, { error: "Tindakan admin tidak valid." });
      }

      if (method === "GET" && pathname === "/api/admin/users") {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        if (authUser.role !== "admin") {
          return sendJson(res, 403, { error: "Akses khusus Admin." });
        }
        const rows = await db.prepare(`
          SELECT * FROM users WHERE role != 'admin' ORDER BY id DESC
        `).all();
        return sendJson(res, 200, { users: rows.map(formatUser) });
      }

      const communityUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/community$/);
      if (method === "PATCH" && communityUserMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        if (authUser.role !== "admin") {
          return sendJson(res, 403, { error: "Akses khusus Admin." });
        }
        const userId = Number(communityUserMatch[1]);
        const target = await db.prepare("SELECT * FROM users WHERE id = ? AND role != 'admin'").get(userId);
        if (!target) {
          return sendJson(res, 404, { error: "Pengguna tidak ditemukan." });
        }
        const body = await readJsonBody(req);
        const isCommunity = Boolean(body.isCommunity);
        await db.prepare("UPDATE users SET is_community = ? WHERE id = ?").run(isCommunity ? 1 : 0, userId);
        const now = new Date().toISOString();
        const message = isCommunity
          ? "Selamat! Akunmu kini memiliki badge Komunitas (HMJ/Kampus) dari Admin."
          : "Badge Komunitas pada akunmu telah dicabut oleh Admin.";
        await db.prepare("INSERT INTO notifications (user_id, message, is_read, created_at) VALUES (?, ?, 0, ?)")
          .run(userId, message, now);
        const updated = await db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
        return sendJson(res, 200, { user: formatUser(updated) });
      }

      const blockUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/block$/);
      if (method === "PATCH" && blockUserMatch) {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          return sendJson(res, 401, { error: "Silakan masuk terlebih dahulu." });
        }
        if (authUser.role !== "admin") {
          return sendJson(res, 403, { error: "Akses khusus Admin." });
        }
        const userId = Number(blockUserMatch[1]);
        const target = await db.prepare("SELECT * FROM users WHERE id = ? AND role != 'admin'").get(userId);
        if (!target) {
          return sendJson(res, 404, { error: "Pengguna tidak ditemukan." });
        }
        const body = await readJsonBody(req);
        const isBlocked = Boolean(body.isBlocked);
        await db.prepare("UPDATE users SET is_blocked = ? WHERE id = ?").run(isBlocked ? 1 : 0, userId);
        if (isBlocked) {
          await db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
        }
        const now = new Date().toISOString();
        const message = isBlocked
          ? "Akunmu diblokir oleh Admin OperBuku karena pelanggaran aturan komunitas."
          : "Pemblokiran akunmu telah dibuka oleh Admin OperBuku.";
        await db.prepare("INSERT INTO notifications (user_id, message, is_read, created_at) VALUES (?, ?, 0, ?)")
          .run(userId, message, now);
        const updated = await db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
        return sendJson(res, 200, { user: formatUser(updated) });
      }

      return sendJson(res, 404, { error: "Endpoint tidak ditemukan." });
    } catch (error) {
      // Error dari driver database (mysql2 / sqlite) membawa properti `code`.
      // Catat di log server, tapi jangan tampilkan detailnya (host, user, SQL) ke browser.
      if (error && typeof error === "object" && error.code) {
        console.error("[api] Kesalahan database:", error);
        return sendJson(res, 500, { error: "Terjadi kesalahan pada server. Silakan coba lagi." });
      }
      const message = error instanceof Error ? error.message : "Terjadi kesalahan pada server.";
      return sendJson(res, 400, { error: message });
    }
  };
}
