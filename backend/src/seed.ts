import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { resolveProjectPath } from "./config/environment.js";
import { createDatabase, provisionAdmin } from "./database.js";

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) before seeding.");
}

const filename = resolveProjectPath(process.env.DATABASE_PATH ?? "backend/data/events.sqlite");
mkdirSync(dirname(filename), { recursive: true });
const database = createDatabase(filename);
provisionAdmin(database, email, password);
const count = database.prepare("SELECT COUNT(*) AS count FROM events").get() as { count: number };

if (count.count === 0) {
  const daysFromNow = (days: number, hour: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  const insert = database.prepare(`
    INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const seedEvents = database.transaction(() => {
    insert.run("AFTERGLOW-01", "Afterglow: A Rooftop Session", "The Glasshouse, Downtown", "concert", daysFromNow(8, 20), 38, 84);
    insert.run("FIELDNOTES-02", "Fieldnotes Design Summit", "Foundry Arts Centre", "conference", daysFromNow(15, 9), 65, 120);
    insert.run("COURTSIDE-03", "City Lights: Finals Night", "Northbank Arena", "sports", daysFromNow(23, 18), 52, 16);
    insert.run("MOONLIGHT-04", "A Midsummer Night’s Dream", "Orchid Theatre", "theatre", daysFromNow(31, 19), 29, 64);
    insert.run("SUNDOWN-05", "Sundown Sounds Festival", "Riverside Park", "festival", daysFromNow(45, 16), 74, 240);
  });
  seedEvents();
  console.log("Added five upcoming sample events.");
} else {
  console.log("Existing event data found; sample events were not added.");
}

console.log(`Admin account ready for ${email}.`);
database.close();
