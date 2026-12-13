import type Database from "better-sqlite3";
import type { RequestHandler } from "express";
import { z } from "zod";
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  eventDto,
  findEventById,
  listUpcomingEvents,
  searchUpcomingEvents,
  updateEvent,
} from "../models/eventModel.js";
import { parseId, sendValidationError } from "../utils/http.js";

const categories = ["concert", "conference", "sports", "theatre", "festival", "other"] as const;
const eventSchema = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(150),
  venue: z.string().trim().min(1).max(150),
  category: z.enum(categories),
  startsAt: z.iso.datetime(),
  ticketPrice: z.number().finite().min(0),
  seatsAvailable: z.number().int().min(0),
});
const eventUpdateSchema = eventSchema.partial();
const seatsSchema = z.object({ seats: z.number().int().min(1) });
const searchSchema = z.object({
  name: z.string().optional(),
  venue: z.string().optional(),
  category: z.enum(categories).optional(),
  startDate: z.iso.datetime().optional(),
  endDate: z.iso.datetime().optional(),
  minPrice: z.coerce.number().finite().min(0).optional(),
  maxPrice: z.coerce.number().finite().min(0).optional(),
});

function isDuplicateEventCode(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed: events.event_code");
}

export function createEventController(database: Database.Database) {
  const list: RequestHandler = (_request, response) => {
    response.json(listUpcomingEvents(database).map(eventDto));
  };

  const search: RequestHandler = (request, response) => {
    const parsed = searchSchema.safeParse(request.query);
    if (!parsed.success) return sendValidationError(response, parsed.error);
    response.json(searchUpcomingEvents(database, parsed.data).map(eventDto));
  };

  const create: RequestHandler = (request, response) => {
    const parsed = eventSchema.safeParse(request.body);
    if (!parsed.success) return sendValidationError(response, parsed.error);
    try {
      response.status(201).json(eventDto(createEvent(database, parsed.data)));
    } catch (error) {
      if (isDuplicateEventCode(error)) {
        response.status(409).json({ error: "An event with this code already exists." });
        return;
      }
      throw error;
    }
  };

  const update: RequestHandler = (request, response) => {
    const id = parseId(request.params.id);
    const parsed = eventUpdateSchema.safeParse(request.body);
    if (!id) return response.status(400).json({ error: "Event ID must be a positive integer." });
    if (!parsed.success) return sendValidationError(response, parsed.error);
    if (Object.keys(parsed.data).length === 0) return response.status(400).json({ error: "Provide at least one event field to update." });
    const existing = findEventById(database, id);
    if (!existing) return response.status(404).json({ error: "Event not found." });
    const changes = {
      code: existing.event_code,
      name: existing.name,
      venue: existing.venue,
      category: existing.category,
      startsAt: existing.starts_at,
      ticketPrice: existing.ticket_price,
      seatsAvailable: existing.seats_available,
      ...parsed.data,
    };
    try {
      response.json(eventDto(updateEvent(database, id, changes)));
    } catch (error) {
      if (isDuplicateEventCode(error)) {
        response.status(409).json({ error: "An event with this code already exists." });
        return;
      }
      throw error;
    }
  };

  const remove: RequestHandler = (request, response) => {
    const id = parseId(request.params.id);
    if (!id) return response.status(400).json({ error: "Event ID must be a positive integer." });
    if (!deleteEvent(database, id)) return response.status(404).json({ error: "Event not found." });
    response.status(204).end();
  };

  const addSeats: RequestHandler = (request, response) => {
    const id = parseId(request.params.id);
    const parsed = seatsSchema.safeParse(request.body);
    if (!id) return response.status(400).json({ error: "Event ID must be a positive integer." });
    if (!parsed.success) return sendValidationError(response, parsed.error);
    const updated = addEventSeats(database, id, parsed.data.seats);
    if (!updated) return response.status(404).json({ error: "Event not found." });
    response.json(eventDto(updated));
  };

  return { list, search, create, update, remove, addSeats };
}
