// One error shape for every API call, browser or server.
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** Message safe to show to a user. Never show raw backend errors. */
export function toUserMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.status === 401) return "Your session has expired. Please sign in again.";
    if (e.status === 403) return "You do not have permission to do this.";
    if (e.status === 404) return "Not found.";
    if (e.status === 422 || e.status === 400) return e.message || "Please check the form.";
  }
  return "Something went wrong. Please try again.";
}
