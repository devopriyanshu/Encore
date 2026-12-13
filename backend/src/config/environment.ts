import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

dotenv.config({ path: resolve(projectRoot, ".env") });

export function resolveProjectPath(path: string): string {
  return resolve(projectRoot, path);
}
