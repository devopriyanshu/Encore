import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type Database from "better-sqlite3";
import { createApp } from "../src/app.js";
import { createDatabase } from "../src/database.js";

function dateInFuture(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe("Event ticket booking API", () => {
  let app: Express;
  let database: Database.Database;
  let attendeeToken: string;
  let adminToken: string;
  let eventId: number;

  beforeEach(async () => {
    database = createDatabase(":memory:");
    app = createApp({ database, jwtSecret: "test-secret", adminEmail: "admin@example.com", adminPassword: "admin-password" });
    await request(app).post("/api/auth/register").send({
      name: "Alex Attendee",
      email: "alex@example.com",
      password: "attendee-password",
    }).expect(201);
    const login = await request(app).post("/api/auth/login").send({
      email: "alex@example.com",
      password: "attendee-password",
    }).expect(200);
    attendeeToken = login.body.token;
    const adminLogin = await request(app).post("/api/auth/login").send({
      email: "admin@example.com",
      password: "admin-password",
    }).expect(200);
    adminToken = adminLogin.body.token;
    const event = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send({
      code: "JAZZ-2028",
      name: "Summer Jazz Night",
      venue: "Harbor Hall",
      category: "concert",
      startsAt: dateInFuture(45),
      ticketPrice: 42.5,
      seatsAvailable: 4,
    }).expect(201);
    eventId = event.body.id;
  });

  afterEach(() => database.close());

  it("allows registration and login but never lets public registration choose an admin role", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Pat User",
      email: "pat@example.com",
      password: "some-long-password",
      role: "admin",
    }).expect(201);

    expect(response.body.user.role).toBe("attendee");
    await request(app).post("/api/auth/register").send({
      name: "Duplicate",
      email: "alex@example.com",
      password: "some-long-password",
    }).expect(409);
  });

  it("rejects event creation and changes by non-admin users", async () => {
    await request(app).get("/api/events").expect(401);
    await request(app).post("/api/events").set("Authorization", `Bearer ${attendeeToken}`).send({
      code: "NOPE",
      name: "Not allowed",
      venue: "Somewhere",
      category: "theatre",
      startsAt: dateInFuture(60),
      ticketPrice: 10,
      seatsAvailable: 10,
    }).expect(403);
  });

  it("rejects duplicate event codes and provides a useful conflict response", async () => {
    const response = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send({
      code: "JAZZ-2028",
      name: "Another Jazz Night",
      venue: "Other Hall",
      category: "concert",
      startsAt: dateInFuture(60),
      ticketPrice: 10,
      seatsAvailable: 10,
    }).expect(409);
    expect(response.body.error).toMatch(/code/i);

    const second = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send({
      code: "THEATRE-28",
      name: "Evening at the Theatre",
      venue: "West Stage",
      category: "theatre",
      startsAt: "2028-08-01T18:00:00.000Z",
      ticketPrice: 20,
      seatsAvailable: 10,
    }).expect(201);
    await request(app).put(`/api/events/${second.body.id}`).set("Authorization", `Bearer ${adminToken}`).send({ code: "JAZZ-2028" }).expect(409);
  });

  it("books tickets atomically, captures the price, and rejects invalid quantities without changing inventory", async () => {
    const response = await request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${attendeeToken}`).send({ tickets: 2 }).expect(201);
    expect(response.body.booking).toMatchObject({ tickets: 2, totalPrice: 85, status: "confirmed" });

    for (const tickets of [0, -1, 1.5, 5]) {
      await request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${attendeeToken}`).send({ tickets }).expect(400);
    }

    const listing = await request(app).get("/api/events").set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    expect(listing.body[0].seatsAvailable).toBe(2);
  });

  it("cancels only the owner's upcoming booking once and restores the seats", async () => {
    const booked = await request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${attendeeToken}`).send({ tickets: 3 }).expect(201);
    const bookingId = booked.body.booking.id;
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${adminToken}`).expect(404);
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${attendeeToken}`).expect(409);

    const listing = await request(app).get("/api/events").set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    expect(listing.body[0].seatsAvailable).toBe(4);
    const bookings = await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    expect(bookings.body[0].status).toBe("cancelled");
  });

  it("supports event filters and admin seat additions", async () => {
    const filters = new URLSearchParams({
      category: "concert",
      name: "Jazz",
      venue: "Harbor",
      startDate: dateInFuture(30),
      endDate: dateInFuture(60),
      minPrice: "40",
      maxPrice: "50",
    });
    const matches = await request(app).get(`/api/events/search?${filters.toString()}`)
      .set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    expect(matches.body).toHaveLength(1);

    await request(app).post(`/api/events/${eventId}/add-seats`).set("Authorization", `Bearer ${adminToken}`).send({ seats: 5 }).expect(200);
    const listing = await request(app).get("/api/events").set("Authorization", `Bearer ${attendeeToken}`).expect(200);
    expect(listing.body[0].seatsAvailable).toBe(9);
  });

  it("rejects booking after an event starts without changing seats", async () => {
    await database.prepare("UPDATE events SET starts_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", eventId);
    await request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${attendeeToken}`).send({ tickets: 1 })
      .expect(400).expect(({ body }) => expect(body.error).toMatch(/already started/i));
    const seats = database.prepare("SELECT seats_available FROM events WHERE id = ?").get(eventId) as { seats_available: number };
    expect(seats.seats_available).toBe(4);
  });

  it("prevents cancellation once the event has started and preserves the confirmed booking", async () => {
    const booked = await request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${attendeeToken}`).send({ tickets: 1 }).expect(201);
    await database.prepare("UPDATE events SET starts_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", eventId);
    await request(app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set("Authorization", `Bearer ${attendeeToken}`)
      .expect(400).expect(({ body }) => expect(body.error).toMatch(/before the event starts/i));
    const booking = database.prepare("SELECT status FROM bookings WHERE id = ?").get(booked.body.booking.id) as { status: string };
    const seats = database.prepare("SELECT seats_available FROM events WHERE id = ?").get(eventId) as { seats_available: number };
    expect(booking.status).toBe("confirmed");
    expect(seats.seats_available).toBe(3);
  });
});
