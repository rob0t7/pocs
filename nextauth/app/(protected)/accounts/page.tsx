import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { goFetch, type Account } from "@/lib/go";
import { requireSession } from "@/lib/session";

export default function AccountsPage() {
  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <Link href="/accounts/new" className="rounded bg-black px-4 py-2 text-white">
          New account
        </Link>
      </div>
      <Suspense fallback={<p>Loading accounts…</p>}>
        <AccountList />
      </Suspense>
    </>
  );
}

async function AccountList() {
  await requireSession();
  const res = await goFetch("/accounts");
  if (res.status === 401) redirect("/login");
  if (!res.ok) return <p className="text-red-600">The Go API answered {res.status}.</p>;
  const { items } = (await res.json()) as { items: Account[] };
  if (items.length === 0) return <p>No accounts yet.</p>;
  return (
    <ul className="divide-y rounded border">
      {items.map((a) => (
        <li key={a.id} className="flex items-center justify-between px-4 py-2">
          <Link href={`/accounts/${a.id}`} className="underline">
            {a.name}
          </Link>
          {/* The list has no ETag header; each item's version is its ETag value. */}
          <span className="font-mono text-sm text-zinc-500">version {a.version}</span>
        </li>
      ))}
    </ul>
  );
}
