import cors from "cors";
import type Database from "better-sqlite3";
import express from "express";
import { provisionAdmin } from "./database.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { createAuthRoutes } from "./routes/authRoutes.js";
import { createBookingRoutes } from "./routes/bookingRoutes.js";
import { createEventRoutes } from "./routes/eventRoutes.js";

interface AppOptions {
  database: Database.Database;
  jwtSecret: string;
  adminEmail: string;
  adminPassword: string;
  webOrigin?: string;
}

export function createApp(options: AppOptions) {
  const { database, jwtSecret, adminEmail, adminPassword, webOrigin } = options;
  provisionAdmin(database, adminEmail, adminPassword);
  const app = express();
  app.use(cors({ origin: webOrigin ?? true }));
  app.use(express.json({ limit: "32kb" }));

  app.use("/api/auth", createAuthRoutes(database, jwtSecret));
  app.use("/api/events", createEventRoutes(database, jwtSecret));
  app.use("/api/bookings", createBookingRoutes(database, jwtSecret));
  app.use(errorHandler);

  return app;
}
