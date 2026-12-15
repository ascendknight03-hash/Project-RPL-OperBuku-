import { describe, expect, it } from "vitest";
import type { Listing } from "./catalog";
import {
  loadSavedIds,
  loadUserListings,
  saveSavedIds,
  saveUserListings
} from "./listingStorage";

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const listing: Listing = {
  Id: 42, Title: "Diktat Kalkulus II", Author: "Tim Dosen", Course: "Kalkulus II",
  CourseCode: "MA2121", Faculty: "Matematika", Campus: "ITB · Ganesha",
  Semester: "Semester 2", Distribution: "Hibah", Price: 0, Condition: 8,
  ConditionNote: "Lengkap", MeetingPoint: "Perpustakaan", Owner: "Nadia",
  Whatsapp: "628123456789", Image: "book.jpg", Availability: "Tersedia",
  Tags: ["Baru ditambahkan"], IsNew: true
};

describe("user listing storage", () => {
  it("returns an empty collection when no user listings are saved", () => {
    expect(loadUserListings(new MemoryStorage())).toEqual([]);
  });

  it("restores a published listing after saving and reloading", () => {
    const storage = new MemoryStorage();
    saveUserListings([listing], storage);

    expect(loadUserListings(storage)).toEqual([listing]);
  });

  it("rejects malformed persisted data instead of treating it as valid listings", () => {
    const storage = new MemoryStorage();
    storage.setItem("operbuku-listings", JSON.stringify([{ Title: "Incomplete" }]));

    expect(() => loadUserListings(storage)).toThrow("Data listing di penyimpanan browser tidak valid.");
  });
});

describe("saved listing IDs storage", () => {
  it("persists and restores saved listing IDs across reloads", () => {
    const storage = new MemoryStorage();
    expect(loadSavedIds(storage)).toEqual([]);

    saveSavedIds([1, 42], storage);
    expect(loadSavedIds(storage)).toEqual([1, 42]);
  });

  it("rejects malformed saved IDs", () => {
    const storage = new MemoryStorage();
    storage.setItem("operbuku-saved-ids", JSON.stringify(["not-a-number"]));

    expect(() => loadSavedIds(storage)).toThrow("Data simpanan di penyimpanan browser tidak valid.");
  });
});
