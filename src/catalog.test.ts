import { describe, expect, it } from "vitest";
import {
  SEMESTERS,
  filterListings,
  normalizeListingPrice,
  normalizeWhatsapp,
  type Listing
} from "./catalog";

const listings: Listing[] = [
  {
    Id: 1, Title: "Kalkulus Dasar", Author: "Nadia", Course: "Kalkulus",
    CourseCode: "MA101", Faculty: "Matematika", Campus: "Kampus A", Semester: "Semester 1",
    Distribution: "Hibah", Price: 0, Condition: 8, ConditionNote: "Lengkap",
    MeetingPoint: "Perpustakaan", Owner: "Nadia", Whatsapp: "628123456789",
    Image: "", Availability: "Tersedia", Tags: ["Diktat lokal"]
  },
  {
    Id: 2, Title: "Algoritma", Author: "Rafi", Course: "Pemrograman",
    CourseCode: "IF201", Faculty: "Informatika", Campus: "Kampus B", Semester: "Semester 2",
    Distribution: "Beli murah", Price: 25000, Condition: 7, ConditionNote: "Ada stabilo",
    MeetingPoint: "Kantin", Owner: "Rafi", Whatsapp: "628123456780",
    Image: "", Availability: "Tersedia", Tags: ["Buku teks"]
  },
  {
    Id: 3, Title: "Struktur Data", Author: "Alya", Course: "Algoritma",
    CourseCode: "IF202", Faculty: "Informatika", Campus: "Kampus B", Semester: "Semester 6",
    Distribution: "Barter", Price: 0, Condition: 9, ConditionNote: "Baik",
    MeetingPoint: "Lobi", Owner: "Alya", Whatsapp: "628123456781",
    Image: "", Availability: "Tersedia", Tags: ["Buku teks"]
  }
];

const defaultFilters = {
  search: "", mode: "Semua", faculty: "Semua jurusan",
  campus: "Semua kampus", semester: "Semua semester", sort: "Terbaru"
};

describe("filterListings", () => {
  it("searches case-insensitively across title, course code, and tags", () => {
    expect(filterListings(listings, { ...defaultFilters, search: "  if20 " }).map((item) => item.Id))
      .toEqual([3, 2]);
    expect(filterListings(listings, { ...defaultFilters, search: "diktat lokal" }).map((item) => item.Id))
      .toEqual([1]);
  });

  it("applies the distribution and academic filters together including semesters 5-8", () => {
    expect(SEMESTERS).toHaveLength(8);
    expect(SEMESTERS[7]).toBe("Semester 8");

    const result = filterListings(listings, {
      ...defaultFilters, mode: "Barter", faculty: "Informatika",
      campus: "Kampus B", semester: "Semester 6"
    });
    expect(result.map((item) => item.Id)).toEqual([3]);
  });

  it("filters saved listings when savedIds is provided", () => {
    expect(filterListings(listings, { ...defaultFilters, savedIds: [1, 3] }).map((item) => item.Id))
      .toEqual([3, 1]);
    expect(filterListings(listings, { ...defaultFilters, savedIds: [] })).toEqual([]);
  });

  it("sorts by lowest price or newest listing", () => {
    expect(filterListings(listings, { ...defaultFilters, sort: "Harga terendah" }).map((item) => item.Id))
      .toEqual([1, 3, 2]);
    expect(filterListings(listings, defaultFilters).map((item) => item.Id)).toEqual([3, 2, 1]);
  });
});

describe("listing domain validation", () => {
  it("forces price to 0 for Hibah and Barter and requires positive price for Beli murah", () => {
    expect(normalizeListingPrice("Hibah", 50000)).toBe(0);
    expect(normalizeListingPrice("Barter", 25000)).toBe(0);
    expect(normalizeListingPrice("Beli murah", 35000)).toBe(35000);
    expect(() => normalizeListingPrice("Beli murah", 0)).toThrow("Untuk skema Beli murah");
  });

  it("normalizes Indonesian WhatsApp numbers and rejects invalid formats", () => {
    expect(normalizeWhatsapp("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsapp("+62 812 3456 789")).toBe("628123456789");
    expect(normalizeWhatsapp("6289876543210")).toBe("6289876543210");
    expect(() => normalizeWhatsapp("12345")).toThrow("Nomor WhatsApp tidak valid");
    expect(() => normalizeWhatsapp("0211234567")).toThrow("Nomor WhatsApp tidak valid");
  });
});
