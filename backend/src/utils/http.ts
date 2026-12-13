import type { Response } from "express";
import { ZodError } from "zod";

export function parseId(value: string): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function sendValidationError(response: Response, error: ZodError): void {
  response.status(400).json({
    error: "Invalid request.",
    details: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
  });
}
