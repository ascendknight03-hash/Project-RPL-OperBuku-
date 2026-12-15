export const SEMESTERS = [
  "Semester 1",
  "Semester 2",
  "Semester 3",
  "Semester 4",
  "Semester 5",
  "Semester 6",
  "Semester 7",
  "Semester 8"
];

export const DISTRIBUTIONS = ["Hibah", "Barter", "Beli murah"];
export const AVAILABILITIES = ["Tersedia", "Dipesan", "Selesai", "Dicabut"];

const OWNER_STATUS_TRANSITIONS = {
  Tersedia: ["Dipesan", "Dicabut"],
  Dipesan: ["Tersedia", "Selesai", "Dicabut"],
  Selesai: [],
  Dicabut: []
};

export function validateOwnerStatusTransition(currentStatus, nextStatus) {
  if (!AVAILABILITIES.includes(nextStatus)) {
    throw new Error("Status ketersediaan tidak valid.");
  }
  const allowed = OWNER_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Status tidak dapat diubah dari ${currentStatus} ke ${nextStatus}.`);
  }
}

export function normalizeEmail(raw) {
  const email = String(raw || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Format email tidak valid.");
  }
  return email;
}

export function isCampusEmail(email) {
  const domain = email.split("@")[1] || "";
  return domain.endsWith(".ac.id") || domain.endsWith(".edu") || domain.includes(".edu.");
}

export function normalizeListingPrice(distribution, rawPrice) {
  if (distribution !== "Beli murah") {
    return 0;
  }
  const parsed = Number(rawPrice);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("Untuk skema Beli murah, harga harus lebih dari Rp0.");
  }
  return Math.round(parsed);
}

export function normalizeWhatsapp(raw) {
  const cleaned = String(raw || "").trim().replace(/[\s\-().]/g, "").replace(/^\+/, "");
  const normalized = cleaned.startsWith("0") ? `62${cleaned.slice(1)}` : cleaned;
  if (!/^628\d{7,12}$/.test(normalized)) {
    throw new Error("Nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (10–15 digit).");
  }
  return normalized;
}
