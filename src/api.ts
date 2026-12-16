import type { Availability, Distribution, Listing } from "./catalog";

export type UserProfile = {
  Id: number;
  Email: string;
  Role: "mahasiswa" | "admin";
  IsCommunity: boolean;
  IsBlocked: boolean;
  Name: string;
  Campus: string;
  Faculty: string;
  Whatsapp: string;
  ProfileCompleted: boolean;
  IsCampusEmail: boolean;
};

export type AppNotification = {
  Id: number;
  Message: string;
  IsRead: boolean;
  CreatedAt: string;
};

export type AdminReport = {
  Id: number;
  ListingId: number;
  ListingTitle: string;
  ListingCourseCode: string;
  ListingAvailability: string;
  OwnerId: number | null;
  OwnerName: string;
  OwnerEmail: string;
  OwnerIsBlocked: boolean;
  ReporterName: string;
  Reason: string;
  Status: "pending" | "resolved" | "dismissed";
  AdminNote: string;
  CreatedAt: string;
};

const TOKEN_STORAGE_KEY = "operbuku-auth-token";

function getStoredToken(): string {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function setStoredToken(token: string): void {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const response = await fetch(path, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data.error === "string"
        ? data.error
        : `Permintaan ke server gagal (HTTP ${response.status}).`
    );
  }
  return data as T;
}

export async function fetchSession(): Promise<UserProfile | null> {
  const data = await apiRequest<{ user: UserProfile | null }>("/api/auth/me");
  return data.user;
}

export async function loginAccount(email: string, password: string): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile; token?: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  if (data.token) setStoredToken(data.token);
  return data.user;
}

export async function registerAccount(email: string, password: string): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile; token?: string }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  if (data.token) setStoredToken(data.token);
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
  } finally {
    setStoredToken("");
  }
}

export async function updateProfile(payload: {
  name: string;
  campus: string;
  faculty: string;
  whatsapp: string;
}): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile }>("/api/auth/profile", {
    method: "PUT",
    body: JSON.stringify(payload)
  });
  return data.user;
}

export async function fetchListings(): Promise<Listing[]> {
  const data = await apiRequest<{ listings: Listing[] }>("/api/listings");
  return data.listings;
}

export type CreateListingPayload = {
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
  Image?: string;
};

export async function createListing(payload: CreateListingPayload): Promise<Listing> {
  const data = await apiRequest<{ listing: Listing }>("/api/listings", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  return data.listing;
}

export async function fetchSavedIds(): Promise<number[]> {
  const data = await apiRequest<{ savedIds: number[] }>("/api/saved");
  return data.savedIds;
}

export async function toggleSavedListing(listingId: number): Promise<number[]> {
  const data = await apiRequest<{ savedIds: number[] }>(`/api/saved/${listingId}/toggle`, {
    method: "POST"
  });
  return data.savedIds;
}

export async function uploadPhoto(dataUrl: string): Promise<string> {
  const data = await apiRequest<{ imageUrl: string }>("/api/uploads", {
    method: "POST",
    body: JSON.stringify({ dataUrl })
  });
  return data.imageUrl;
}

export async function fetchMyListings(): Promise<Listing[]> {
  const data = await apiRequest<{ listings: Listing[] }>("/api/my-listings");
  return data.listings;
}

export async function updateListing(listingId: number, payload: CreateListingPayload): Promise<Listing> {
  const data = await apiRequest<{ listing: Listing }>(`/api/listings/${listingId}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
  return data.listing;
}

export async function updateListingStatus(
  listingId: number,
  availability: Exclude<Availability, "Dicabut">
): Promise<Listing> {
  const data = await apiRequest<{ listing: Listing }>(`/api/listings/${listingId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ availability })
  });
  return data.listing;
}

export async function deleteListing(listingId: number): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/listings/${listingId}`, {
    method: "DELETE"
  });
}

export async function submitReport(listingId: number, reason: string): Promise<void> {
  await apiRequest<{ report: unknown }>("/api/reports", {
    method: "POST",
    body: JSON.stringify({ listingId, reason })
  });
}

export async function fetchNotifications(): Promise<AppNotification[]> {
  const data = await apiRequest<{ notifications: AppNotification[] }>("/api/notifications");
  return data.notifications;
}

export async function markNotificationsRead(): Promise<void> {
  await apiRequest<{ ok: boolean }>("/api/notifications/read", {
    method: "POST"
  });
}

export async function fetchAdminReports(): Promise<AdminReport[]> {
  const data = await apiRequest<{ reports: AdminReport[] }>("/api/admin/reports");
  return data.reports;
}

export async function resolveAdminReport(
  reportId: number,
  action: "takedown" | "block_owner" | "dismiss",
  adminNote: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/admin/reports/${reportId}/resolve`, {
    method: "POST",
    body: JSON.stringify({ action, adminNote })
  });
}

export async function fetchAdminUsers(): Promise<UserProfile[]> {
  const data = await apiRequest<{ users: UserProfile[] }>("/api/admin/users");
  return data.users;
}

export async function toggleCommunityBadge(userId: number, isCommunity: boolean): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile }>(`/api/admin/users/${userId}/community`, {
    method: "PATCH",
    body: JSON.stringify({ isCommunity })
  });
  return data.user;
}

export async function toggleUserBlock(userId: number, isBlocked: boolean): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile }>(`/api/admin/users/${userId}/block`, {
    method: "PATCH",
    body: JSON.stringify({ isBlocked })
  });
  return data.user;
}
