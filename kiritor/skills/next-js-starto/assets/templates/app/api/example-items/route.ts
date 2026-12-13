// BFF endpoint for client-side search. Re-checks the session; returns only the DTO.
import { NextResponse, type NextRequest } from "next/server";
import { isApiError } from "@/lib/api/errors";
import { requireSession } from "@/lib/auth/session";
import { ItemFiltersSchema } from "@/features/_example/schemas";
import { getItems } from "@/features/_example/server/items";

export async function GET(request: NextRequest) {
  try {
    await requireSession();
    const parsed = ItemFiltersSchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? undefined });
    if (!parsed.success) return NextResponse.json({ code: "BAD_REQUEST", message: "Invalid query" }, { status: 400 });
    const items = await getItems(parsed.data);
    return NextResponse.json(items);
  } catch (e) {
    const status = isApiError(e) ? e.status : 500;
    return NextResponse.json({ code: "ERROR", message: status === 401 ? "Not signed in" : "Request failed" }, { status });
  }
}
