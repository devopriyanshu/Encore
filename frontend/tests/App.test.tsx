import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Event booking experience", () => {
  it("signs in, shows upcoming events, and disables booking for sold-out events", async () => {
    const upcoming = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/login")) {
        return Response.json({ token: "session-token", user: { id: 8, name: "Alex", email: "alex@example.com", role: "attendee" } });
      }
      if (url.endsWith("/events")) {
        return Response.json([
          { id: 1, code: "JAZZ-28", name: "Summer Jazz Night", venue: "Harbor Hall", category: "concert", startsAt: upcoming(45), ticketPrice: 42.5, seatsAvailable: 4 },
          { id: 2, code: "SOLD-28", name: "Sold Out Symphony", venue: "Grand Hall", category: "concert", startsAt: upcoming(60), ticketPrice: 55, seatsAvailable: 0 },
        ]);
      }
      if (url.endsWith("/events/1/book")) {
        return Response.json({ booking: { id: 11, eventId: 1, eventName: "Summer Jazz Night", tickets: 1, totalPrice: 42.5, status: "confirmed" } });
      }
      if (url.endsWith("/bookings/me")) {
        return Response.json([{ id: 11, eventId: 1, eventName: "Summer Jazz Night", eventStartsAt: upcoming(45), tickets: 1, totalPrice: 42.5, bookedAt: new Date().toISOString(), status: "confirmed" }]);
      }
      if (url.endsWith("/bookings/11/cancel")) {
        return Response.json({ booking: { id: 11, eventId: 1, status: "cancelled" } });
      }
      return Response.json([]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/email/i), "alex@example.com");
    await user.type(screen.getByLabelText(/password/i), "attendee-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Summer Jazz Night")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /book tickets/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^sold out$/i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /book tickets/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/You're in!/);
    const bookingCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/events/1/book"));
    expect(bookingCall?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(bookingCall?.[1]?.body))).toEqual({ tickets: 1 });
    await waitFor(() => {
      const eventCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/events"));
      expect(eventCall).toBeDefined();
      expect(new Headers(eventCall?.[1]?.headers).get("Authorization")).toBe("Bearer session-token");
    });

    await user.click(screen.getByRole("button", { name: "My tickets" }));
    await user.click(await screen.findByRole("button", { name: "Cancel booking" }));
    expect(await screen.findByText(/Booking cancelled/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discover" }));
    expect(await screen.findByText("4 left")).toBeInTheDocument();
  });
});
