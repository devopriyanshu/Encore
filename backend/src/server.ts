import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createApp } from "./app.js";
import { resolveProjectPath } from "./config/environment.js";
import { createDatabase } from "./database.js";

const jwtSecret = process.env.JWT_SECRET;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (!jwtSecret || jwtSecret.length < 32) throw new Error("JWT_SECRET must be set to at least 32 characters.");
if (!adminEmail || !adminPassword || adminPassword.length < 12) {
  throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) must be configured.");
}

const databasePath = resolveProjectPath(process.env.DATABASE_PATH ?? "backend/data/events.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });
const database = createDatabase(databasePath);
const app = createApp({
  database,
  jwtSecret,
  adminEmail,
  adminPassword,
  webOrigin: process.env.WEB_ORIGIN,
});
const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => console.log(`Event Tickets API listening on http://localhost:${port}`));

function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
