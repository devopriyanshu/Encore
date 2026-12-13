export type User = {
  id: number;
  name: string;
  email: string;
  role: "attendee" | "admin";
};

export type EventItem = {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
};

export type Booking = {
  id: number;
  eventId: number;
  eventName: string;
  eventStartsAt: string;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: "confirmed" | "cancelled";
};

export type EventDraft = Omit<EventItem, "id">;
