import { Router } from "express";
import type Database from "better-sqlite3";
import { createBookingController } from "../controllers/bookingController.js";
import { requireAuth } from "../middleware/auth.js";

export function createBookingRoutes(database: Database.Database, jwtSecret: string): Router {
  const router = Router();
  const controller = createBookingController(database);

  router.use(requireAuth(jwtSecret));
  router.get("/me", controller.mine);
  router.post("/:id/cancel", controller.cancel);
  return router;
}
