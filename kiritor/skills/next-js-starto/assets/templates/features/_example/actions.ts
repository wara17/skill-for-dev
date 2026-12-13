"use server";
// Every Server Action is a public endpoint: authn, validate, authz, then act.
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { isApiError, toUserMessage } from "@/lib/api/errors";
import { DeleteItemSchema } from "./schemas";
import { removeItem } from "./server/items";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function deleteItem(input: unknown): Promise<ActionResult> {
  try {
    await requireSession();                                  // 1. authenticate
    const parsed = DeleteItemSchema.safeParse(input);        // 2. validate
    if (!parsed.success) return { ok: false, error: "Invalid input" };
    // 3. authorize: TODO check this user may delete parsed.data.id (backend also checks)
    await removeItem(parsed.data.id);                        // 4. data function
    revalidatePath("/example-items");                        // 5. refresh server data
    return { ok: true };
  } catch (e) {
    if (!isApiError(e)) console.error("[deleteItem] unexpected error");
    return { ok: false, error: toUserMessage(e) };           // small, safe result
  }
}
