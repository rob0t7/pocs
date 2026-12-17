import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/session";
import { NewAccountForm } from "./new-account-form";

export default function NewAccountPage() {
  return (
    <>
      <Link href="/accounts" className="underline">
        ← Accounts
      </Link>
      <h1 className="text-2xl font-semibold">New account</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireSession();
  return <NewAccountForm />;
}
