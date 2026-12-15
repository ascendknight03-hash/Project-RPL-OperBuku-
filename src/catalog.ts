export type Distribution = "Hibah" | "Barter" | "Beli murah";
export type Availability = "Tersedia" | "Dipesan" | "Selesai" | "Dicabut";

export const SEMESTERS = [
  "Semester 1",
  "Semester 2",
  "Semester 3",
  "Semester 4",
  "Semester 5",
  "Semester 6",
  "Semester 7",
  "Semester 8"
] as const;

export type Listing = {
  Id: number;
  OwnerId?: number | null;
  Title: string;
  Author: string;
  Course: string;
  CourseCode: string;
  Faculty: string;
  Campus: string;
  Semester: string;
  Distribution: Distribution;
  Price: number;
  Condition: number;
  ConditionNote: string;
  MeetingPoint: string;
  Owner: string;
  OwnerIsCommunity?: boolean;
  Whatsapp: string;
  WhatsappHidden?: boolean;
  Image: string;
  Availability: Availability;
  Tags: string[];
  IsNew?: boolean;
};

export type CatalogFilters = {
  search: string;
  mode: string;
  faculty: string;
  campus: string;
  semester: string;
  sort: string;
  savedIds?: number[];
};

export function normalizeListingPrice(distribution: Distribution, rawPrice: number): number {
  if (distribution !== "Beli murah") {
    return 0;
  }
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    throw new Error("Untuk skema Beli murah, harga harus lebih dari Rp0.");
  }
  return Math.round(rawPrice);
}

export function normalizeWhatsapp(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, "").replace(/^\+/, "");
  const normalized = cleaned.startsWith("0") ? `62${cleaned.slice(1)}` : cleaned;
  if (!/^628\d{7,12}$/.test(normalized)) {
    throw new Error("Nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (10–15 digit).");
  }
  return normalized;
}

export function filterListings(listings: Listing[], filters: CatalogFilters): Listing[] {
  const term = filters.search.trim().toLowerCase();
  const savedSet = filters.savedIds ? new Set(filters.savedIds) : null;
  const result = listings.filter((item) => {
    if (savedSet && !savedSet.has(item.Id)) {
      return false;
    }
    const matchesSearch = !term || [
      item.Title, item.Author, item.Course, item.CourseCode, item.Tags.join(" ")
    ].some((value) => value.toLowerCase().includes(term));
    return matchesSearch && (filters.mode === "Semua" || item.Distribution === filters.mode)
      && (filters.faculty === "Semua jurusan" || item.Faculty === filters.faculty)
      && (filters.campus === "Semua kampus" || item.Campus === filters.campus)
      && (filters.semester === "Semua semester" || item.Semester === filters.semester);
  });

  return result.sort((first, second) => filters.sort === "Harga terendah"
    ? first.Price - second.Price
    : second.Id - first.Id);
}
