import { Router } from "express";
import type Database from "better-sqlite3";
import { createBookingController } from "../controllers/bookingController.js";
import { createEventController } from "../controllers/eventController.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

export function createEventRoutes(database: Database.Database, jwtSecret: string): Router {
  const router = Router();
  const controller = createEventController(database);
  const bookingController = createBookingController(database);
  const authenticate = requireAuth(jwtSecret);

  router.use(authenticate);
  router.get("/", controller.list);
  router.get("/search", controller.search);
  router.post("/", requireAdmin, controller.create);
  router.put("/:id", requireAdmin, controller.update);
  router.delete("/:id", requireAdmin, controller.remove);
  router.post("/:id/book", bookingController.book);
  router.post("/:id/add-seats", requireAdmin, controller.addSeats);
  return router;
}
