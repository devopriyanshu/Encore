import type Database from "better-sqlite3";

export type UserRecord = {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: "attendee" | "admin";
};

export function createAttendee(
  database: Database.Database,
  name: string,
  email: string,
  passwordHash: string,
): number {
  const result = database.prepare(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'attendee')",
  ).run(name, email, passwordHash);
  return Number(result.lastInsertRowid);
}

export function findUserByEmail(database: Database.Database, email: string): UserRecord | undefined {
  return database.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?").get(email) as UserRecord | undefined;
}
