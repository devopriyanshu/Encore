import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight, ArrowRight, CalendarDays, Check, ChevronDown, Clock3, Compass, LogOut,
  MapPin, Minus, Plus, Search, ShieldCheck, Sparkles, Ticket, TicketCheck, X,
} from "lucide-react";
import { api } from "./api";
import type { Booking, EventDraft, EventItem, User } from "./types";

type View = "events" | "bookings";
type Filters = { name: string; venue: string; category: string; startDate: string; endDate: string; minPrice: string; maxPrice: string };
const emptyFilters: Filters = { name: "", venue: "", category: "", startDate: "", endDate: "", minPrice: "", maxPrice: "" };
const eventCategories = ["concert", "conference", "sports", "theatre", "festival", "other"];
const artStyles = ["art-peach", "art-violet", "art-blue", "art-green", "art-rose"];

function readSession(): { token: string | null; user: User | null } {
  try {
    const user = localStorage.getItem("encore-user");
    return { token: localStorage.getItem("encore-token"), user: user ? JSON.parse(user) as User : null };
  } catch {
    localStorage.removeItem("encore-user");
    localStorage.removeItem("encore-token");
    return { token: null, user: null };
  }
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(value));
}

function isBookable(event: EventItem): boolean {
  return event.seatsAvailable > 0 && new Date(event.startsAt).getTime() > Date.now();
}

export function App() {
  const initialSession = useMemo(readSession, []);
  const [token, setToken] = useState(initialSession.token);
  const [user, setUser] = useState<User | null>(initialSession.user);
  const [view, setView] = useState<View>("events");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ticketCounts, setTicketCounts] = useState<Record<number, number>>({});
  const [showEventForm, setShowEventForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);

  useEffect(() => {
    if (!token) return;
    setIsLoading(true);
    api.events(token)
      .then(setEvents)
      .catch((cause: unknown) => setError(messageOf(cause)))
      .finally(() => setIsLoading(false));
  }, [token]);

  function messageOf(cause: unknown): string {
    return cause instanceof Error ? cause.message : "Something went wrong. Please try again.";
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsLoading(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");
    try {
      if (authMode === "register") {
        await api.register(String(data.get("name") ?? ""), email, password);
      }
      const session = await api.login(email, password);
      localStorage.setItem("encore-token", session.token);
      localStorage.setItem("encore-user", JSON.stringify(session.user));
      setToken(session.token);
      setUser(session.user);
      setView("events");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setIsLoading(false);
    }
  }

  function signOut() {
    localStorage.removeItem("encore-token");
    localStorage.removeItem("encore-user");
    setToken(null);
    setUser(null);
    setEvents([]);
    setBookings([]);
  }

  async function runSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setError("");
    setIsLoading(true);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (!value) continue;
      if (key === "startDate") params.set(key, new Date(`${value}T00:00:00.000Z`).toISOString());
      else if (key === "endDate") params.set(key, new Date(`${value}T23:59:59.999Z`).toISOString());
      else params.set(key, value);
    }
    try {
      setEvents(params.size ? await api.searchEvents(token, params) : await api.events(token));
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setIsLoading(false);
    }
  }

  async function openBookings() {
    if (!token) return;
    setView("bookings");
    setError("");
    setIsLoading(true);
    try {
      setBookings(await api.bookings(token));
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setIsLoading(false);
    }
  }

  async function bookEvent(event: EventItem) {
    if (!token) return;
    const tickets = ticketCounts[event.id] ?? 1;
    setError("");
    try {
      await api.book(token, event.id, tickets);
      setNotice(`You're in! ${tickets} ${tickets === 1 ? "ticket is" : "tickets are"} yours for ${event.name}.`);
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, seatsAvailable: item.seatsAvailable - tickets } : item));
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function cancelBooking(booking: Booking) {
    if (!token) return;
    setError("");
    try {
      await api.cancel(token, booking.id);
      setBookings((current) => current.map((item) => item.id === booking.id ? { ...item, status: "cancelled" } : item));
      setEvents((current) => current.map((event) => event.id === booking.eventId ? { ...event, seatsAvailable: event.seatsAvailable + booking.tickets } : event));
      setNotice("Booking cancelled. Your seats have been returned.");
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function saveEvent(eventDraft: EventDraft) {
    if (!token) return;
    setError("");
    try {
      if (editingEvent) {
        await api.updateEvent(token, editingEvent.id, eventDraft);
        setNotice("Event details updated.");
      } else {
        await api.createEvent(token, eventDraft);
        setNotice("Your event is live.");
      }
      setShowEventForm(false);
      setEditingEvent(null);
      setEvents(await api.events(token));
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function deleteEvent(event: EventItem) {
    if (!token || !window.confirm(`Remove "${event.name}" from the listings?`)) return;
    setError("");
    try {
      await api.deleteEvent(token, event.id);
      setEvents((current) => current.filter((item) => item.id !== event.id));
      setNotice("Event removed.");
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function addSeats(eventId: number, seats: number) {
    if (!token || seats < 1) return;
    setError("");
    try {
      const updated = await api.addSeats(token, eventId, seats);
      setEvents((current) => current.map((item) => item.id === eventId ? updated : item));
      setNotice(`${seats} seats added.`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  if (!token || !user) {
    return (
      <main className="auth-page">
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
        <a className="wordmark auth-wordmark" href="#" aria-label="Encore home"><span className="brand-mark"><Ticket size={19} /></span> encore<span className="brand-period">.</span></a>
        <section className="auth-card">
          <div className="eyebrow"><Sparkles size={14} /> YOUR NEXT GREAT STORY STARTS HERE</div>
          <h1>{authMode === "login" ? "The good stuff is waiting." : "Let's make it official."}</h1>
          <p className="auth-intro">{authMode === "login" ? "Sign in to find your people, your place, your next unforgettable night." : "Create your account and get closer to the moments you'll remember."}</p>
          <form onSubmit={submitAuth} className="auth-form">
            {authMode === "register" && <label>Your name<input name="name" autoComplete="name" minLength={2} required placeholder="Alex Morgan" /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
            <label>Password<input name="password" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={8} required placeholder="At least 8 characters" /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary auth-submit" disabled={isLoading}>{isLoading ? "One moment…" : authMode === "login" ? "Sign in" : "Create account"}<ArrowRight size={17} /></button>
          </form>
          <p className="auth-switch">
            {authMode === "login" ? "New around here?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setError(""); setAuthMode(authMode === "login" ? "register" : "login"); }}>
              {authMode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <div className="auth-foot"><ShieldCheck size={15} /> Your account details stay private and secure.</div>
        </section>
      </main>
    );
  }

  const upcomingCount = events.length;
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="wordmark" href="#" aria-label="Encore home"><span className="brand-mark"><Ticket size={18} /></span> encore<span className="brand-period">.</span></a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={view === "events" ? "nav-link active" : "nav-link"} onClick={() => setView("events")}>Discover</button>
          <button className={view === "bookings" ? "nav-link active" : "nav-link"} onClick={openBookings}>My tickets</button>
        </nav>
        <div className="topbar-right">
          {user.role === "admin" && <button className="button button-outline admin-top" onClick={() => { setEditingEvent(null); setShowEventForm(true); }}><Plus size={16} /> Add event</button>}
          <div className="user-chip"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-name">{user.name.split(" ")[0]}</span></div>
          <button className="icon-button signout-button" onClick={signOut} aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </header>

      <main className="main-content">
        <section className="welcome-row">
          <div>
            <div className="eyebrow"><Compass size={14} /> THE CITY IS YOURS</div>
            <h1>{view === "events" ? <>Find your <span>next moment.</span></> : <>Your nights, <span>all in one place.</span></>}</h1>
            <p>{view === "events" ? "The best plans aren't planned. Find the ones that feel like you." : "Every great night out, right where you left it."}</p>
          </div>
          <div className="ticket-count"><span className="count-icon"><TicketCheck size={19} /></span><span><strong>{view === "events" ? upcomingCount : bookings.length}</strong><small>{view === "events" ? "events to explore" : "bookings"}</small></span><ArrowDownRight className="count-arrow" size={18} /></div>
        </section>

        {error && <div className="toast toast-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
        {notice && <div className="toast toast-success" role="status"><Check size={17} /><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={16} /></button></div>}

        {view === "events" ? (
          <>
            <section className="feature-banner">
              <div className="feature-glow" />
              <div className="feature-content">
                <span className="feature-kicker"><span className="live-dot" /> MADE FOR YOUR MOMENT</span>
                <h2>Do something<br />worth remembering.</h2>
                <p>From front-row nights to front-page stories.</p>
                <a href="#event-list" className="feature-link">Explore what’s on <ArrowRight size={16} /></a>
              </div>
              <div className="feature-art" aria-hidden="true">
                <div className="art-sun" /><div className="art-ring art-ring-one" /><div className="art-ring art-ring-two" />
                <div className="art-word">LIVE<span>’26</span></div><div className="art-caption">THE NIGHT IS YOUNG</div>
              </div>
              <div className="feature-number">01<span>/04</span></div>
            </section>

            <section className="discover-section" id="event-list">
              <div className="section-heading">
                <div><div className="eyebrow section-eyebrow"><Sparkles size={13} /> CURATED FOR YOU</div><h2>What’s happening</h2></div>
                <span className="results-label">{events.length} {events.length === 1 ? "event" : "events"} <span className="results-dot" /> sorted by date</span>
              </div>
              <form className="search-panel" onSubmit={runSearch}>
                <label className="search-field"><Search size={18} /><input value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} placeholder="Search event name" aria-label="Search events by name" /></label>
                <label className="filter-field"><span>Category</span><select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })} aria-label="Category"><option value="">All events</option>{eventCategories.map((category) => <option key={category} value={category}>{capitalize(category)}</option>)}</select><ChevronDown size={14} /></label>
                <label className="filter-field price-filter"><span>Price from</span><input aria-label="Minimum price" type="number" min="0" value={filters.minPrice} onChange={(event) => setFilters({ ...filters, minPrice: event.target.value })} placeholder="$0" /></label>
                <button className="button button-search" type="submit"><Search size={16} /><span>Find events</span></button>
                <button className="advanced-toggle" type="button" aria-expanded={showAdvancedFilters} onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}>More filters <ChevronDown size={13} /></button>
                {showAdvancedFilters && <div className="advanced-filters">
                  <label>Venue<input aria-label="Venue" value={filters.venue} onChange={(event) => setFilters({ ...filters, venue: event.target.value })} placeholder="Venue name" /></label>
                  <label>From<input aria-label="Start date" type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} /></label>
                  <label>Through<input aria-label="End date" type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} /></label>
                  <label>Price up to<input aria-label="Maximum price" type="number" min="0" value={filters.maxPrice} onChange={(event) => setFilters({ ...filters, maxPrice: event.target.value })} placeholder="$250" /></label>
                </div>}
              </form>

              {isLoading ? <div className="loading-state"><span className="spinner" /> Finding your next moment…</div> : events.length ? (
                <div className="event-grid">
                  {events.map((event, index) => <EventCard key={event.id} event={event} index={index} isAdmin={user.role === "admin"} ticketCount={ticketCounts[event.id] ?? 1} onTicketCountChange={(count) => setTicketCounts((current) => ({ ...current, [event.id]: count }))} onBook={() => bookEvent(event)} onEdit={() => { setEditingEvent(event); setShowEventForm(true); }} onDelete={() => deleteEvent(event)} onAddSeats={addSeats} />)}
                </div>
              ) : <div className="empty-state"><div className="empty-icon"><CalendarDays size={23} /></div><h3>No events found just yet</h3><p>Try a different search, or check back soon for something good.</p><button className="text-button" onClick={() => { setFilters(emptyFilters); void api.events(token).then(setEvents).catch((cause: unknown) => setError(messageOf(cause))); }}>Clear filters <ArrowRight size={15} /></button></div>}
            </section>
          </>
        ) : (
          <section className="discover-section bookings-section">
            <div className="section-heading"><div><div className="eyebrow section-eyebrow"><TicketCheck size={13} /> YOUR PLANS</div><h2>My tickets</h2></div></div>
            {isLoading ? <div className="loading-state"><span className="spinner" /> Loading your plans…</div> : bookings.length ? (
              <div className="booking-list">{bookings.map((booking) => {
                const canCancel = booking.status === "confirmed" && new Date(booking.eventStartsAt).getTime() > Date.now();
                return <article className="booking-card" key={booking.id}>
                  <div className="booking-date"><strong>{formatDate(booking.eventStartsAt, { day: "2-digit" })}</strong><span>{formatDate(booking.eventStartsAt, { month: "short" }).toUpperCase()}</span></div>
                  <div className="booking-info"><span className="category-label">YOUR TICKET</span><h3>{booking.eventName}</h3><p><CalendarDays size={14} />{formatDate(booking.eventStartsAt, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}<span className="inline-divider">·</span><Clock3 size={14} />{formatDate(booking.eventStartsAt, { hour: "numeric", minute: "2-digit" })}</p></div>
                  <div className="booking-meta"><strong>{booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}</strong><span>${booking.totalPrice.toFixed(2)}</span><span className={booking.status === "confirmed" ? "status-pill confirmed" : "status-pill cancelled"}>{booking.status}</span></div>
                  {canCancel && <button className="button button-cancel" onClick={() => cancelBooking(booking)}>Cancel booking</button>}
                </article>;
              })}</div>
            ) : <div className="empty-state"><div className="empty-icon"><Ticket size={23} /></div><h3>Your next story is out there</h3><p>You haven’t booked any events yet. Let’s change that.</p><button className="text-button" onClick={() => setView("events")}>Explore events <ArrowRight size={15} /></button></div>}
          </section>
        )}

        <footer className="site-footer"><span>© 2026 Encore, for the nights that stay with you.</span><span>Made for the moment <span className="footer-heart">✳</span></span></footer>
      </main>

      {showEventForm && user.role === "admin" && <EventForm event={editingEvent} onClose={() => { setShowEventForm(false); setEditingEvent(null); }} onSave={saveEvent} />}
    </div>
  );
}

function EventCard({ event, index, isAdmin, ticketCount, onTicketCountChange, onBook, onEdit, onDelete, onAddSeats }: {
  event: EventItem; index: number; isAdmin: boolean; ticketCount: number;
  onTicketCountChange: (count: number) => void; onBook: () => void; onEdit: () => void; onDelete: () => void;
  onAddSeats: (eventId: number, seats: number) => void;
}) {
  const available = isBookable(event);
  const [seatAddition, setSeatAddition] = useState("10");
  return (
    <article className="event-card">
      <div className={`event-art ${artStyles[index % artStyles.length]}`}>
        <span className="category-chip">{event.category}</span>
        <span className="event-art-shape" aria-hidden="true" />
        <span className="event-art-type">{event.category.slice(0, 1).toUpperCase()}</span>
        <span className="event-art-code">{event.code}</span>
        {event.seatsAvailable === 0 && <span className="soldout-ribbon">SOLD OUT</span>}
      </div>
      <div className="event-card-body">
        <div className="event-date-line"><span className="event-date-month">{formatDate(event.startsAt, { month: "short" }).toUpperCase()}</span><span>{formatDate(event.startsAt, { day: "numeric" })}, {formatDate(event.startsAt, { year: "numeric" })}</span><span className="date-separator">·</span><span>{formatDate(event.startsAt, { hour: "numeric", minute: "2-digit" })}</span></div>
        <h3>{event.name}</h3>
        <p className="event-venue"><MapPin size={14} />{event.venue}</p>
        <div className="event-card-bottom"><div><strong>${event.ticketPrice.toFixed(2)}</strong><span> / ticket</span></div><span className={event.seatsAvailable <= 5 && event.seatsAvailable > 0 ? "seats-count low" : "seats-count"}>{event.seatsAvailable > 0 ? `${event.seatsAvailable} left` : "Sold out"}</span></div>
        {isAdmin ? (
          <div className="admin-actions">
            <div className="admin-event-controls"><button className="button button-admin" onClick={onEdit}>Edit</button><button className="button button-admin danger" onClick={onDelete}>Delete</button></div>
            <div className="seat-control"><input aria-label={`Seats to add for ${event.name}`} type="number" min="1" value={seatAddition} onChange={(e) => setSeatAddition(e.target.value)} /><button className="button button-admin" onClick={() => onAddSeats(event.id, Number(seatAddition))}>Add seats</button></div>
          </div>
        ) : (
          <div className="booking-controls">
            <div className="quantity-control"><button aria-label={`Remove one ticket for ${event.name}`} disabled={ticketCount <= 1} onClick={() => onTicketCountChange(ticketCount - 1)}><Minus size={13} /></button><span>{ticketCount}</span><button aria-label={`Add one ticket for ${event.name}`} disabled={ticketCount >= event.seatsAvailable} onClick={() => onTicketCountChange(ticketCount + 1)}><Plus size={13} /></button></div>
            <button className="button button-book" disabled={!available} onClick={onBook}>{event.seatsAvailable === 0 ? "Sold out" : available ? "Book tickets" : "Event started"}<ArrowRight size={15} /></button>
          </div>
        )}
      </div>
    </article>
  );
}

function EventForm({ event, onClose, onSave }: { event: EventItem | null; onClose: () => void; onSave: (event: EventDraft) => void }) {
  const [error, setError] = useState("");
  const startsAtValue = event ? new Date(new Date(event.startsAt).getTime() - new Date(event.startsAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
  function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const data = new FormData(formEvent.currentTarget);
    const startsAt = new Date(String(data.get("startsAt"))).toISOString();
    const draft: EventDraft = {
      code: String(data.get("code")).trim(),
      name: String(data.get("name")).trim(),
      venue: String(data.get("venue")).trim(),
      category: String(data.get("category")),
      startsAt,
      ticketPrice: Number(data.get("ticketPrice")),
      seatsAvailable: Number(data.get("seatsAvailable")),
    };
    if (!draft.startsAt || Number.isNaN(draft.ticketPrice) || Number.isNaN(draft.seatsAvailable)) {
      setError("Enter a valid event date, price, and seat count.");
      return;
    }
    onSave(draft);
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title">
        <div className="modal-heading"><div><div className="eyebrow"><Sparkles size={13} /> EVENT STUDIO</div><h2 id="event-modal-title">{event ? "Edit event" : "Add a new event"}</h2></div><button className="icon-button" aria-label="Close event form" onClick={onClose}><X size={18} /></button></div>
        <form className="event-form" onSubmit={submit}>
          <label>Event name<input name="name" defaultValue={event?.name} required maxLength={150} placeholder="The Midnight Sessions" /></label>
          <div className="form-row"><label>Event code<input name="code" defaultValue={event?.code} required maxLength={40} placeholder="MIDNIGHT-26" /></label><label>Category<select name="category" defaultValue={event?.category ?? "concert"}>{eventCategories.map((category) => <option key={category} value={category}>{capitalize(category)}</option>)}</select></label></div>
          <label>Venue<input name="venue" defaultValue={event?.venue} required maxLength={150} placeholder="The Grand Hall" /></label>
          <div className="form-row"><label>Date & time<input name="startsAt" type="datetime-local" defaultValue={startsAtValue} required /></label><label>Price per ticket<input name="ticketPrice" type="number" min="0" step="0.01" defaultValue={event?.ticketPrice} required placeholder="45.00" /></label></div>
          <label>Seats available<input name="seatsAvailable" type="number" min="0" step="1" defaultValue={event?.seatsAvailable} required placeholder="120" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions"><button className="button button-outline" type="button" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit">{event ? "Save changes" : "Publish event"}<ArrowRight size={15} /></button></div>
        </form>
      </section>
    </div>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
