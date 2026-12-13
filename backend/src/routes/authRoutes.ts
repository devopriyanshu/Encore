import { Router } from "express";
import type Database from "better-sqlite3";
import { createAuthController } from "../controllers/authController.js";

export function createAuthRoutes(database: Database.Database, jwtSecret: string): Router {
  const router = Router();
  const controller = createAuthController(database, jwtSecret);
  router.post("/register", controller.register);
  router.post("/login", controller.login);
  return router;
}
