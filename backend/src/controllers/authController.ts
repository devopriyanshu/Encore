import bcrypt from "bcryptjs";
import type Database from "better-sqlite3";
import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { findUserByEmail, createAttendee } from "../models/userModel.js";
import { sendValidationError } from "../utils/http.js";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254),
  password: z.string().min(8).max(72),
});
const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

export function createAuthController(database: Database.Database, jwtSecret: string) {
  const register: RequestHandler = (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) return sendValidationError(response, parsed.error);
    const { name, email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const id = createAttendee(database, name, normalizedEmail, bcrypt.hashSync(password, 12));
      response.status(201).json({ user: { id, name, email: normalizedEmail, role: "attendee" } });
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE constraint failed: users.email")) {
        response.status(409).json({ error: "An account with this email already exists." });
        return;
      }
      throw error;
    }
  };

  const login: RequestHandler = (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return sendValidationError(response, parsed.error);
    const email = parsed.data.email.trim().toLowerCase();
    const user = findUserByEmail(database, email);
    if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) {
      response.status(401).json({ error: "Email or password is incorrect." });
      return;
    }
    const token = jwt.sign({ role: user.role }, jwtSecret, { subject: String(user.id), expiresIn: "8h" });
    response.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  };

  return { register, login };
}
