import type Database from "better-sqlite3";
import type { RequestHandler } from "express";
import { z } from "zod";
import { bookTickets, cancelBooking, listUserBookings, bookingDto } from "../models/bookingModel.js";
import { parseId, sendValidationError } from "../utils/http.js";

const ticketsSchema = z.object({ tickets: z.number().int().min(1) });

export function createBookingController(database: Database.Database) {
  const book: RequestHandler = (request, response) => {
    const eventId = parseId(request.params.id);
    const parsed = ticketsSchema.safeParse(request.body);
    if (!eventId) return response.status(400).json({ error: "Event ID must be a positive integer." });
    if (!parsed.success) return sendValidationError(response, parsed.error);
    const result = bookTickets(database, request.user!.id, eventId, parsed.data.tickets);
    response.status(result.status).json(result.body);
  };

  const mine: RequestHandler = (request, response) => {
    const bookings = listUserBookings(database, request.user!.id);
    response.json(bookings.map((booking) => bookingDto(booking, booking.event_name, booking.event_starts_at)));
  };

  const cancel: RequestHandler = (request, response) => {
    const bookingId = parseId(request.params.id);
    if (!bookingId) return response.status(400).json({ error: "Booking ID must be a positive integer." });
    const result = cancelBooking(database, request.user!.id, bookingId);
    response.status(result.status).json(result.body);
  };

  return { book, mine, cancel };
}
