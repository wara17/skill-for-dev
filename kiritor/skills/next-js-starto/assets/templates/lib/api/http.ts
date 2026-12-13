// Browser-safe HTTP client. Calls this app's own endpoints (same origin: /api/*).
// It never handles tokens: the browser sends the HttpOnly session cookie by itself.
import type { z } from "zod";
import { ApiError } from "./errors";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function request<T>(method: Method, url: string, schema: z.ZodType<T>, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    method,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? "HTTP_ERROR", err.message ?? res.statusText);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(500, "INVALID_RESPONSE", "Unexpected response shape");
  return parsed.data;
}

export const http = {
  get: <T>(url: string, schema: z.ZodType<T>, init?: RequestInit) => request("GET", url, schema, undefined, init),
  post: <T>(url: string, body: unknown, schema: z.ZodType<T>, init?: RequestInit) => request("POST", url, schema, body, init),
  put: <T>(url: string, body: unknown, schema: z.ZodType<T>, init?: RequestInit) => request("PUT", url, schema, body, init),
  patch: <T>(url: string, body: unknown, schema: z.ZodType<T>, init?: RequestInit) => request("PATCH", url, schema, body, init),
  delete: <T>(url: string, schema: z.ZodType<T>, init?: RequestInit) => request("DELETE", url, schema, undefined, init),
};
