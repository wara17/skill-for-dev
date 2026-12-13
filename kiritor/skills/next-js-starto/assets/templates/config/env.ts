// Server env. Import only from server code (this file imports "server-only").
// Public values used in the browser go in a separate file with NEXT_PUBLIC_ names only.
import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // TODO: set to the backend base URL, e.g. https://api.example.com
  API_BASE_URL: z.url().optional(),
  // Name of the HttpOnly cookie that holds the session/access token.
  SESSION_COOKIE_NAME: z.string().min(1).default("session"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Print field names only, never values.
  throw new Error(`Invalid env: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
}

export const env = parsed.data;
