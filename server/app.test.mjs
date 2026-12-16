import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable, Writable } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.mjs";
import { createDatabase } from "./db.mjs";

const cleanups = [];

async function createTestClient() {
  const db = await createDatabase(":memory:");
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), "operbuku-uploads-"));
  const handle = createApp({ db, uploadsDir });
  cleanups.push(
    () => db.close(),
    () => fs.rmSync(uploadsDir, { recursive: true, force: true })
  );

  async function request(method, path, { body, headers = {}, preParsedBody } = {}) {
    const payload = body !== undefined && preParsedBody === undefined
      ? Buffer.from(JSON.stringify(body), "utf8")
      : Buffer.alloc(0);
    const req = Readable.from(payload.length ? [payload] : []);
    req.url = path;
    req.method = method;
    req.headers = { ...headers };
    if (preParsedBody !== undefined) {
      req.body = preParsedBody;
    }

    let statusCode = 200;
    let resHeaders = {};
    const chunks = [];

    const res = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      }
    });
    res.writeHead = (status, hdrs = {}) => {
      statusCode = status;
      resHeaders = { ...hdrs };
      return res;
    };

    await handle(req, res);
    const text = Buffer.concat(chunks).toString("utf8");
    return {
      status: statusCode,
      headers: resHeaders,
      json: () => JSON.parse(text)
    };
  }

  return { db, request };
}

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()();
  }
});

describe("OperBuku API (auth, privacy, listings, saved)", () => {
  it("hides owner WhatsApp numbers from unauthenticated visitors and reveals them after login", async () => {
    const { request } = await createTestClient();

    const guestRes = await request("GET", "/api/listings");
    expect(guestRes.status).toBe(200);
    const guestData = guestRes.json();
    expect(guestData.listings.length).toBeGreaterThanOrEqual(6);
    expect(guestData.listings.every((item) => item.Whatsapp === "" && item.WhatsappHidden === true)).toBe(true);

    const loginRes = await request("POST", "/api/auth/login", {
      body: { email: "nadia@std.itb.ac.id", password: "mahasiswa123" }
    });
    expect(loginRes.status).toBe(200);
    const { token } = loginRes.json();

    const authRes = await request("GET", "/api/listings", {
      headers: { authorization: `Bearer ${token}` }
    });
    const authData = authRes.json();
    expect(authData.listings.every((item) => item.Whatsapp.startsWith("628") && item.WhatsappHidden === false)).toBe(true);
  });

  it("enforces registration, one-time profile completion, and normalized listing creation", async () => {
    const { request } = await createTestClient();

    const registerRes = await request("POST", "/api/auth/register", {
      body: { email: "baru@gmail.com", password: "password123" }
    });
    expect(registerRes.status).toBe(201);
    const regData = registerRes.json();
    expect(regData.user.ProfileCompleted).toBe(false);
    expect(regData.user.IsCampusEmail).toBe(false);

    const blockedCreateRes = await request("POST", "/api/listings", {
      headers: { authorization: `Bearer ${regData.token}` },
      body: {
        Title: "Aljabar Linear", Author: "Anton", Course: "Aljabar",
        CourseCode: "MA1201", Faculty: "Matematika", Campus: "ITB · Ganesha",
        Semester: "Semester 2", Distribution: "Hibah", Price: 10000,
        Condition: 8, ConditionNote: "Bersih", MeetingPoint: "Perpustakaan"
      }
    });
    expect(blockedCreateRes.status).toBe(403);

    const profileRes = await request("PUT", "/api/auth/profile", {
      headers: { authorization: `Bearer ${regData.token}` },
      body: {
        name: "Budi S.",
        campus: "ITB · Ganesha",
        faculty: "Informatika",
        whatsapp: "0812-3456-7890"
      }
    });
    expect(profileRes.status).toBe(200);
    const profileData = profileRes.json();
    expect(profileData.user.ProfileCompleted).toBe(true);
    expect(profileData.user.Whatsapp).toBe("6281234567890");

    const createRes = await request("POST", "/api/listings", {
      headers: { authorization: `Bearer ${regData.token}` },
      body: {
        Title: "Aljabar Linear", Author: "Anton", Course: "Aljabar",
        CourseCode: "ma1201", Faculty: "Matematika", Campus: "ITB · Ganesha",
        Semester: "Semester 2", Distribution: "Hibah", Price: 99999,
        Condition: 8, ConditionNote: "Bersih", MeetingPoint: "Perpustakaan"
      }
    });
    expect(createRes.status).toBe(201);
    const created = createRes.json();
    expect(created.listing.CourseCode).toBe("MA1201");
    expect(created.listing.Price).toBe(0);
    expect(created.listing.Owner).toBe("Budi S.");
    expect(created.listing.Whatsapp).toBe("6281234567890");
  });

  it("toggles saved listings per user and rejects blocked logins", async () => {
    const { db, request } = await createTestClient();

    const loginRes = await request("POST", "/api/auth/login", {
      body: { email: "hmif@std.itb.ac.id", password: "komunitas123" }
    });
    const { user, token } = loginRes.json();
    expect(user.IsCommunity).toBe(true);

    const toggle1 = await request("POST", "/api/saved/1/toggle", {
      headers: { authorization: `Bearer ${token}` }
    });
    expect(toggle1.json().savedIds).toEqual([1]);

    const toggle2 = await request("POST", "/api/saved/1/toggle", {
      headers: { authorization: `Bearer ${token}` }
    });
    expect(toggle2.json().savedIds).toEqual([]);

    await db.prepare("UPDATE users SET is_blocked = 1 WHERE email = ?").run("hmif@std.itb.ac.id");
    const blockedLogin = await request("POST", "/api/auth/login", {
      body: { email: "hmif@std.itb.ac.id", password: "komunitas123" }
    });
    expect(blockedLogin.status).toBe(403);
  });

  it("supports owner dashboard status transitions, edit, withdraw, and photo upload", async () => {
    const { request } = await createTestClient();

    const nadiaLogin = await request("POST", "/api/auth/login", {
      body: { email: "nadia@std.itb.ac.id", password: "mahasiswa123" }
    });
    const nadiaToken = nadiaLogin.json().token;

    const dimasLogin = await request("POST", "/api/auth/login", {
      body: { email: "dimas@std.itb.ac.id", password: "mahasiswa123" }
    });
    const dimasToken = dimasLogin.json().token;

    const png1x1Base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWukAAAAASUVORK5CYII=";
    const uploadRes = await request("POST", "/api/uploads", {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { dataUrl: `data:image/png;base64,${png1x1Base64}` }
    });
    expect(uploadRes.status).toBe(201);
    const { imageUrl } = uploadRes.json();
    expect(imageUrl.startsWith("/uploads/")).toBe(true);

    const createRes = await request("POST", "/api/listings", {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: {
        Title: "Jaringan Komputer", Author: "Tanenbaum", Course: "Jaringan",
        CourseCode: "IF3130", Faculty: "Informatika", Campus: "ITB · Ganesha",
        Semester: "Semester 5", Distribution: "Beli murah", Price: 45000,
        Condition: 9, ConditionNote: "Mulus", MeetingPoint: "Labtek V",
        Image: imageUrl
      }
    });
    expect(createRes.status).toBe(201);
    const listingId = createRes.json().listing.Id;

    const forbiddenEdit = await request("PUT", `/api/listings/${listingId}`, {
      headers: { authorization: `Bearer ${dimasToken}` },
      body: {
        Title: "Hack", Author: "X", Course: "X", CourseCode: "XX",
        Faculty: "Informatika", Campus: "ITB · Ganesha", Semester: "Semester 5",
        Distribution: "Hibah", Price: 0, Condition: 5, ConditionNote: "X", MeetingPoint: "X"
      }
    });
    expect(forbiddenEdit.status).toBe(403);

    const editRes = await request("PUT", `/api/listings/${listingId}`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: {
        Title: "Jaringan Komputer Edisi 5", Author: "Tanenbaum", Course: "Jaringan Komputer",
        CourseCode: "IF3130", Faculty: "Informatika", Campus: "ITB · Ganesha",
        Semester: "Semester 5", Distribution: "Barter", Price: 30000,
        Condition: 9, ConditionNote: "Mulus tanpa coretan", MeetingPoint: "Perpustakaan"
      }
    });
    expect(editRes.status).toBe(200);
    expect(editRes.json().listing.Title).toBe("Jaringan Komputer Edisi 5");
    expect(editRes.json().listing.Price).toBe(0);
    expect(editRes.json().listing.Image).toBe(imageUrl);

    const invalidDirectComplete = await request("PATCH", `/api/listings/${listingId}/status`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { availability: "Selesai" }
    });
    expect(invalidDirectComplete.status).toBe(400);

    const toReserved = await request("PATCH", `/api/listings/${listingId}/status`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { availability: "Dipesan" }
    });
    expect(toReserved.status).toBe(200);
    expect(toReserved.json().listing.Availability).toBe("Dipesan");

    const backToAvailable = await request("PATCH", `/api/listings/${listingId}/status`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { availability: "Tersedia" }
    });
    expect(backToAvailable.status).toBe(200);
    expect(backToAvailable.json().listing.Availability).toBe("Tersedia");

    await request("PATCH", `/api/listings/${listingId}/status`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { availability: "Dipesan" }
    });
    const toCompleted = await request("PATCH", `/api/listings/${listingId}/status`, {
      headers: { authorization: `Bearer ${nadiaToken}` },
      body: { availability: "Selesai" }
    });
    expect(toCompleted.status).toBe(200);
    expect(toCompleted.json().listing.Availability).toBe("Selesai");

    const deleteRes = await request("DELETE", `/api/listings/${listingId}`, {
      headers: { authorization: `Bearer ${nadiaToken}` }
    });
    expect(deleteRes.status).toBe(200);

    const myRes = await request("GET", "/api/my-listings", {
      headers: { authorization: `Bearer ${nadiaToken}` }
    });
    expect(myRes.json().listings.some((item) => item.Id === listingId)).toBe(false);
  });

  it("handles student listing reports, admin takedowns with owner notifications, and community badges", async () => {
    const { request } = await createTestClient();

    const dimasLogin = await request("POST", "/api/auth/login", {
      body: { email: "dimas@std.itb.ac.id", password: "mahasiswa123" }
    });
    const dimasToken = dimasLogin.json().token;

    const nadiaLogin = await request("POST", "/api/auth/login", {
      body: { email: "nadia@std.itb.ac.id", password: "mahasiswa123" }
    });
    const nadiaToken = nadiaLogin.json().token;

    const adminLogin = await request("POST", "/api/auth/login", {
      body: { email: "admin@operbuku.id", password: "admin123" }
    });
    const adminToken = adminLogin.json().token;

    const reportRes = await request("POST", "/api/reports", {
      headers: { authorization: `Bearer ${dimasToken}` },
      body: { listingId: 1, reason: "Harga tidak wajar dan foto tidak sesuai." }
    });
    expect(reportRes.status).toBe(201);

    const forbiddenAdmin = await request("GET", "/api/admin/reports", {
      headers: { authorization: `Bearer ${dimasToken}` }
    });
    expect(forbiddenAdmin.status).toBe(403);

    const reportsList = await request("GET", "/api/admin/reports", {
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(reportsList.status).toBe(200);
    const pendingReport = reportsList.json().reports[0];
    expect(pendingReport.ListingId).toBe(1);

    const resolveRes = await request("POST", `/api/admin/reports/${pendingReport.Id}/resolve`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { action: "takedown", adminNote: "Listing terindikasi palsu." }
    });
    expect(resolveRes.status).toBe(200);

    const catalogAfterTakedown = await request("GET", "/api/listings");
    expect(catalogAfterTakedown.json().listings.some((item) => item.Id === 1)).toBe(false);

    const nadiaNotifs = await request("GET", "/api/notifications", {
      headers: { authorization: `Bearer ${nadiaToken}` }
    });
    expect(nadiaNotifs.status).toBe(200);
    expect(nadiaNotifs.json().notifications[0].Message).toContain("diturunkan oleh Admin");
    expect(nadiaNotifs.json().notifications[0].IsRead).toBe(false);

    await request("POST", "/api/notifications/read", {
      headers: { authorization: `Bearer ${nadiaToken}` }
    });
    const nadiaNotifsAfterRead = await request("GET", "/api/notifications", {
      headers: { authorization: `Bearer ${nadiaToken}` }
    });
    expect(nadiaNotifsAfterRead.json().notifications[0].IsRead).toBe(true);

    const usersRes = await request("GET", "/api/admin/users", {
      headers: { authorization: `Bearer ${adminToken}` }
    });
    const dimasUser = usersRes.json().users.find((u) => u.Email === "dimas@std.itb.ac.id");
    expect(dimasUser.IsCommunity).toBe(false);

    const badgeRes = await request("PATCH", `/api/admin/users/${dimasUser.Id}/community`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { isCommunity: true }
    });
    expect(badgeRes.status).toBe(200);
    expect(badgeRes.json().user.IsCommunity).toBe(true);
  });

  it("supports pre-parsed req.body for serverless environments like Vercel", async () => {
    const { request } = await createTestClient();
    const res = await request("POST", "/api/auth/register", {
      preParsedBody: { email: "vercel@student.ac.id", password: "password123" }
    });
    expect(res.status).toBe(201);
    expect(res.json().user.Email).toBe("vercel@student.ac.id");
    expect(res.json().user.IsCampusEmail).toBe(true);
  });
});
