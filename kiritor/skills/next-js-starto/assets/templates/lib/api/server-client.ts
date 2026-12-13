// Server-only client for the separate backend. Reads the session cookie on EVERY call;
// never store a token in a module-level variable. Never log tokens or headers.
import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { z } from "zod";
import { env } from "@/config/env";
import { ApiError } from "./errors";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Options = { body?: unknown; auth?: boolean; init?: RequestInit };

async function request<T>(method: Method, path: string, schema: z.ZodType<T>, { body, auth = true, init }: Options = {}): Promise<T> {
  // Request-time work: lets prerender stop here instead of calling the backend at build time.
  await connection();
  if (!env.API_BASE_URL) throw new ApiError(500, "CONFIG", "API_BASE_URL is not set");

  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (auth) {
    const token = (await cookies()).get(env.SESSION_COOKIE_NAME)?.value;
    if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Not signed in");
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(new URL(path, env.API_BASE_URL), {
    // Authenticated data is per user: never share it through a cache. Opt in per call if safe.
    cache: auth ? "no-store" : undefined,
    ...init,
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    // Log method, path and status only.
    console.error(`[api] ${method} ${path} -> ${res.status}`);
    const err = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? "BACKEND_ERROR", err.message ?? "Backend error");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(502, "INVALID_RESPONSE", `Unexpected response from ${path}`);
  return parsed.data;
}

export const serverApi = {
  get: <T>(path: string, schema: z.ZodType<T>, o?: Omit<Options, "body">) => request("GET", path, schema, o),
  post: <T>(path: string, body: unknown, schema: z.ZodType<T>, o?: Omit<Options, "body">) => request("POST", path, schema, { ...o, body }),
  put: <T>(path: string, body: unknown, schema: z.ZodType<T>, o?: Omit<Options, "body">) => request("PUT", path, schema, { ...o, body }),
  patch: <T>(path: string, body: unknown, schema: z.ZodType<T>, o?: Omit<Options, "body">) => request("PATCH", path, schema, { ...o, body }),
  delete: <T>(path: string, schema: z.ZodType<T>, o?: Omit<Options, "body">) => request("DELETE", path, schema, o),
};
