import { describe, expect, it } from "vitest";
import { filterListings, type Listing } from "./catalog";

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
    CourseCode: "IF202", Faculty: "Informatika", Campus: "Kampus B", Semester: "Semester 3",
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

  it("applies the distribution and academic filters together", () => {
    const result = filterListings(listings, {
      ...defaultFilters, mode: "Beli murah", faculty: "Informatika",
      campus: "Kampus B", semester: "Semester 2"
    });
    expect(result.map((item) => item.Id)).toEqual([2]);
  });

  it("sorts by lowest price or newest listing", () => {
    expect(filterListings(listings, { ...defaultFilters, sort: "Harga terendah" }).map((item) => item.Id))
      .toEqual([1, 3, 2]);
    expect(filterListings(listings, defaultFilters).map((item) => item.Id)).toEqual([3, 2, 1]);
  });
});
