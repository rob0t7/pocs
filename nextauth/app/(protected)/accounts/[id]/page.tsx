import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { goFetch, type Account } from "@/lib/go";
import { requireSession } from "@/lib/session";
import { DeleteAccountForm } from "./delete-account-form";

export default function AccountPage({ params }: PageProps<"/accounts/[id]">) {
  return (
    <>
      <Link href="/accounts" className="underline">
        ← Accounts
      </Link>
      {/* Awaiting params and reading the session are request-time, so both sit inside Suspense. */}
      <Suspense fallback={<p>Loading account…</p>}>
        <AccountDetail params={params} />
      </Suspense>
    </>
  );
}

async function AccountDetail({ params }: { params: PageProps<"/accounts/[id]">["params"] }) {
  const { id } = await params;
  await requireSession();
  const res = await goFetch(`/accounts/${encodeURIComponent(id)}`);
  if (res.status === 401) redirect("/login");
  if (res.status === 404) notFound();
  if (!res.ok) return <p className="text-red-600">The Go API answered {res.status}.</p>;
  const account = (await res.json()) as Account;
  // Kept exactly as received, quotes included, for the delete's If-Match.
  const etag = res.headers.get("etag") ?? "";
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{account.name}</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-sm">
        <dt className="text-zinc-500">id</dt>
        <dd>{account.id}</dd>
        <dt className="text-zinc-500">version</dt>
        <dd>{account.version}</dd>
        <dt className="text-zinc-500">ETag</dt>
        <dd>{etag}</dd>
      </dl>
      <DeleteAccountForm id={account.id} etag={etag} />
    </div>
  );
}
