"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { goFetch, problemDetail, type Account } from "@/lib/go";
import { requireSession } from "@/lib/session";

export type CreateResult = { error: string } | null;

export async function createAccount(_prev: CreateResult, formData: FormData): Promise<CreateResult> {
  await requireSession();
  const name = String(formData.get("name") ?? "");
  const res = await goFetch("/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (res.status === 401) redirect("/login");
  // 400 (an invalid name) and 409 (a duplicate) carry a detail written for the user.
  if (!res.ok) return { error: (await problemDetail(res)) ?? `The Go API answered ${res.status}.` };
  const account = (await res.json()) as Account;
  revalidatePath("/accounts");
  redirect(`/accounts/${account.id}`);
}

export type DeleteResult = { ok: false; conflict: boolean; status?: number };

// Bound to (id, etag) by the form; useActionState's extra arguments are ignored.
export async function deleteAccount(id: string, etag: string): Promise<DeleteResult> {
  await requireSession();
  const res = await goFetch(`/accounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "If-Match": etag },
  });
  if (res.status === 401) redirect("/login");
  // 412: the account changed since the page read it (or the tag was malformed).
  if (res.status === 412) return { ok: false, conflict: true };
  // 428: no usable If-Match was sent. A bug in this app, not something the user did.
  if (res.status === 428) throw new Error("deleteAccount sent no usable If-Match");
  if (!res.ok) return { ok: false, conflict: false, status: res.status };
  revalidatePath("/accounts");
  redirect("/accounts");
}
