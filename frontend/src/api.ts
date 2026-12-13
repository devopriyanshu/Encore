import type { Booking, EventDraft, EventItem, User } from "./types";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 204) return undefined as T;
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Something went wrong. Please try again.");
  return payload;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", undefined, { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (name: string, email: string, password: string) =>
    request<{ user: User }>("/auth/register", undefined, { method: "POST", body: JSON.stringify({ name, email, password }) }),
  events: (token: string) => request<EventItem[]>("/events", token),
  searchEvents: (token: string, params: URLSearchParams) =>
    request<EventItem[]>(`/events/search?${params.toString()}`, token),
  bookings: (token: string) => request<Booking[]>("/bookings/me", token),
  book: (token: string, eventId: number, tickets: number) =>
    request<{ booking: Booking }>(`/events/${eventId}/book`, token, { method: "POST", body: JSON.stringify({ tickets }) }),
  cancel: (token: string, bookingId: number) =>
    request<{ booking: Booking }>(`/bookings/${bookingId}/cancel`, token, { method: "POST" }),
  createEvent: (token: string, event: EventDraft) =>
    request<EventItem>("/events", token, { method: "POST", body: JSON.stringify(event) }),
  updateEvent: (token: string, eventId: number, event: EventDraft) =>
    request<EventItem>(`/events/${eventId}`, token, { method: "PUT", body: JSON.stringify(event) }),
  deleteEvent: (token: string, eventId: number) =>
    request<void>(`/events/${eventId}`, token, { method: "DELETE" }),
  addSeats: (token: string, eventId: number, seats: number) =>
    request<EventItem>(`/events/${eventId}/add-seats`, token, { method: "POST", body: JSON.stringify({ seats }) }),
};
