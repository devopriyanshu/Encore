import type Database from "better-sqlite3";

export type EventRecord = {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: string;
  ticket_price: number;
  seats_available: number;
};

export type EventInput = {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
};

export function eventDto(event: EventRecord) {
  return {
    id: event.id,
    code: event.event_code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.starts_at,
    ticketPrice: event.ticket_price,
    seatsAvailable: event.seats_available,
  };
}

export function listUpcomingEvents(database: Database.Database): EventRecord[] {
  return database.prepare("SELECT * FROM events WHERE starts_at > ? ORDER BY starts_at")
    .all(new Date().toISOString()) as EventRecord[];
}

export function searchUpcomingEvents(
  database: Database.Database,
  query: {
    name?: string;
    venue?: string;
    category?: string;
    startDate?: string;
    endDate?: string;
    minPrice?: number;
    maxPrice?: number;
  },
): EventRecord[] {
  const clauses = ["starts_at > ?"];
  const values: (string | number)[] = [new Date().toISOString()];
  for (const [field, column] of [["name", "name"], ["venue", "venue"], ["category", "category"]] as const) {
    const value = query[field]?.trim();
    if (value) {
      clauses.push(`${column} LIKE ? COLLATE NOCASE`);
      values.push(`%${value}%`);
    }
  }
  if (query.startDate) { clauses.push("starts_at >= ?"); values.push(query.startDate); }
  if (query.endDate) { clauses.push("starts_at <= ?"); values.push(query.endDate); }
  if (query.minPrice !== undefined) { clauses.push("ticket_price >= ?"); values.push(query.minPrice); }
  if (query.maxPrice !== undefined) { clauses.push("ticket_price <= ?"); values.push(query.maxPrice); }
  return database.prepare(`SELECT * FROM events WHERE ${clauses.join(" AND ")} ORDER BY starts_at`).all(...values) as EventRecord[];
}

export function createEvent(database: Database.Database, event: EventInput): EventRecord {
  const result = database.prepare(`
    INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(event.code, event.name, event.venue, event.category, event.startsAt, event.ticketPrice, event.seatsAvailable);
  return findEventById(database, Number(result.lastInsertRowid))!;
}

export function findEventById(database: Database.Database, id: number): EventRecord | undefined {
  return database.prepare("SELECT * FROM events WHERE id = ?").get(id) as EventRecord | undefined;
}

export function updateEvent(database: Database.Database, id: number, event: EventInput): EventRecord {
  database.prepare(`
    UPDATE events SET event_code = ?, name = ?, venue = ?, category = ?, starts_at = ?, ticket_price = ?, seats_available = ?
    WHERE id = ?
  `).run(event.code, event.name, event.venue, event.category, event.startsAt, event.ticketPrice, event.seatsAvailable, id);
  return findEventById(database, id)!;
}

export function deleteEvent(database: Database.Database, id: number): number {
  return database.prepare("DELETE FROM events WHERE id = ?").run(id).changes;
}

export function addEventSeats(database: Database.Database, id: number, seats: number): EventRecord | undefined {
  const result = database.prepare("UPDATE events SET seats_available = seats_available + ? WHERE id = ?").run(seats, id);
  return result.changes ? findEventById(database, id) : undefined;
}
