export type Distribution = "Hibah" | "Barter" | "Beli murah";
export type Availability = "Tersedia" | "Dipesan" | "Selesai";

export type Listing = {
  Id: number;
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
  Whatsapp: string;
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
};

export function filterListings(listings: Listing[], filters: CatalogFilters): Listing[] {
  const term = filters.search.trim().toLowerCase();
  const result = listings.filter((item) => {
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
