import type Database from "better-sqlite3";
import type { EventRecord } from "./eventModel.js";

export type BookingRecord = {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: "confirmed" | "cancelled";
};

export type JoinedBookingRecord = BookingRecord & {
  event_name: string;
  event_starts_at: string;
};

export function bookingDto(booking: BookingRecord, eventName: string, eventStartsAt: string) {
  return {
    id: booking.id,
    eventId: booking.event_id,
    eventName,
    eventStartsAt,
    tickets: booking.tickets,
    totalPrice: booking.total_price,
    bookedAt: booking.booked_at,
    status: booking.status,
  };
}

export function bookTickets(
  database: Database.Database,
  userId: number,
  eventId: number,
  tickets: number,
): { status: number; body: Record<string, unknown> } {
  return database.transaction(() => {
    const event = database.prepare("SELECT * FROM events WHERE id = ?").get(eventId) as EventRecord | undefined;
    if (!event) return { status: 404, body: { error: "Event not found." } };
    if (event.starts_at <= new Date().toISOString()) return { status: 400, body: { error: "This event has already started." } };
    if (tickets > event.seats_available) return { status: 400, body: { error: "Not enough seats are available." } };
    const update = database.prepare("UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?")
      .run(tickets, eventId, tickets);
    if (update.changes !== 1) return { status: 400, body: { error: "Not enough seats are available." } };
    const totalPrice = Math.round(event.ticket_price * tickets * 100) / 100;
    const insert = database.prepare(`
      INSERT INTO bookings (user_id, event_id, tickets, total_price, status) VALUES (?, ?, ?, ?, 'confirmed')
    `).run(userId, eventId, tickets, totalPrice);
    const booking = database.prepare("SELECT * FROM bookings WHERE id = ?").get(Number(insert.lastInsertRowid)) as BookingRecord;
    return { status: 201, body: { booking: bookingDto(booking, event.name, event.starts_at) } };
  })();
}

export function listUserBookings(database: Database.Database, userId: number): JoinedBookingRecord[] {
  return database.prepare(`
    SELECT b.*, e.name AS event_name, e.starts_at AS event_starts_at
    FROM bookings b JOIN events e ON e.id = b.event_id
    WHERE b.user_id = ? ORDER BY b.booked_at DESC
  `).all(userId) as JoinedBookingRecord[];
}

export function cancelBooking(
  database: Database.Database,
  userId: number,
  bookingId: number,
): { status: number; body: Record<string, unknown> } {
  return database.transaction(() => {
    const booking = database.prepare(`
      SELECT b.*, e.name AS event_name, e.starts_at AS event_starts_at
      FROM bookings b JOIN events e ON e.id = b.event_id
      WHERE b.id = ?
    `).get(bookingId) as JoinedBookingRecord | undefined;
    if (!booking || booking.user_id !== userId) return { status: 404, body: { error: "Booking not found." } };
    if (booking.status !== "confirmed") return { status: 409, body: { error: "This booking has already been cancelled." } };
    if (booking.event_starts_at <= new Date().toISOString()) return { status: 400, body: { error: "Bookings can only be cancelled before the event starts." } };
    const update = database.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'confirmed'").run(bookingId);
    if (update.changes !== 1) return { status: 409, body: { error: "This booking has already been cancelled." } };
    database.prepare("UPDATE events SET seats_available = seats_available + ? WHERE id = ?").run(booking.tickets, booking.event_id);
    return {
      status: 200,
      body: { booking: bookingDto({ ...booking, status: "cancelled" }, booking.event_name, booking.event_starts_at) },
    };
  })();
}
