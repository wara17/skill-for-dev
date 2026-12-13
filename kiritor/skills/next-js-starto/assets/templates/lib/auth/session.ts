// Data Access Layer entry for auth. Call requireSession() in every Server Action,
// Route Handler and server data function that needs a user. proxy.ts is NOT enough.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { env } from "@/config/env";
import { ApiError } from "@/lib/api/errors";

export type Session = { token: string };

/** Cached per request. TODO: verify the token (backend /me call or JWT verify) per your auth model. */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(env.SESSION_COOKIE_NAME)?.value;
  return token ? { token } : null;
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Not signed in");
  return session;
}
