import { Suspense } from "react";
import { requireSession } from "@/lib/session";
import { ClientDemo } from "./client-demo";

export default function ClientDemoPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Client demo</h1>
      <p>A client component calling Go through <code>/api/go/*</code>.</p>
      <Suspense fallback={<p>Loading…</p>}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireSession();
  return <ClientDemo />;
}
