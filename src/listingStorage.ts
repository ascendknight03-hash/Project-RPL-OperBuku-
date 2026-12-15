import type { Listing } from "./catalog";

const STORAGE_KEY = "operbuku-listings";
const SAVED_IDS_KEY = "operbuku-saved-ids";

type ListingStorage = Pick<Storage, "getItem" | "setItem">;

function isListing(value: unknown): value is Listing {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.Id === "number"
    && typeof item.Title === "string"
    && typeof item.Author === "string"
    && typeof item.Course === "string"
    && typeof item.CourseCode === "string"
    && typeof item.Faculty === "string"
    && typeof item.Campus === "string"
    && typeof item.Semester === "string"
    && (item.Distribution === "Hibah" || item.Distribution === "Barter" || item.Distribution === "Beli murah")
    && typeof item.Price === "number"
    && typeof item.Condition === "number"
    && typeof item.ConditionNote === "string"
    && typeof item.MeetingPoint === "string"
    && typeof item.Owner === "string"
    && typeof item.Whatsapp === "string"
    && typeof item.Image === "string"
    && (item.Availability === "Tersedia" || item.Availability === "Dipesan" || item.Availability === "Selesai")
    && Array.isArray(item.Tags)
    && item.Tags.every((tag) => typeof tag === "string")
    && (item.IsNew === undefined || typeof item.IsNew === "boolean");
}

export function loadUserListings(storage: ListingStorage): Listing[] {
  const stored = storage.getItem(STORAGE_KEY);
  if (!stored) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isListing)) {
    throw new Error("Data listing di penyimpanan browser tidak valid.");
  }
  return parsed;
}

export function saveUserListings(listings: Listing[], storage: ListingStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(listings));
}

export function loadSavedIds(storage: ListingStorage): number[] {
  const stored = storage.getItem(SAVED_IDS_KEY);
  if (!stored) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === "number" && Number.isFinite(id))) {
    throw new Error("Data simpanan di penyimpanan browser tidak valid.");
  }
  return parsed;
}

export function saveSavedIds(ids: number[], storage: ListingStorage): void {
  storage.setItem(SAVED_IDS_KEY, JSON.stringify(ids));
}
