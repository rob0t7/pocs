import { Suspense } from "react";
import { requireSession } from "@/lib/session";

// Placeholder until M5 lists GET /accounts here.
export default function AccountsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Accounts</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Accounts />
      </Suspense>
    </>
  );
}

async function Accounts() {
  const { user } = await requireSession();
  return <p>Signed in as {user.email}. The account list arrives in M5.</p>;
}
