import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthenticatedUser {
  id: number;
  role: "attendee" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function requireAuth(secret: string) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const header = request.header("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }

    try {
      const payload = jwt.verify(token, secret);
      if (typeof payload === "string" || typeof payload.sub !== "string" || !["attendee", "admin"].includes(String(payload.role))) {
        response.status(401).json({ error: "Invalid authentication token." });
        return;
      }
      request.user = { id: Number(payload.sub), role: payload.role as AuthenticatedUser["role"] };
      next();
    } catch {
      response.status(401).json({ error: "Invalid or expired authentication token." });
    }
  };
}

export function requireAdmin(request: Request, response: Response, next: NextFunction): void {
  if (request.user?.role !== "admin") {
    response.status(403).json({ error: "Administrator access required." });
    return;
  }
  next();
}
