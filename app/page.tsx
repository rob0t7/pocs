import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { auth } from "@/lib/auth";

// Shows who is signed in. Route protection comes in M4; this page only reads the session.
export default function Home() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Prototype</h1>
      <Suspense fallback={<p>Loading session…</p>}>
        <SessionStatus />
      </Suspense>
    </main>
  );
}

async function SessionStatus() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return (
      <p>
        Not signed in. <Link href="/login" className="underline">Sign in</Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <p>
        Signed in as <strong>{session.user.name}</strong> ({session.user.email}).
      </p>
      <SignOutButton />
    </div>
  );
}
