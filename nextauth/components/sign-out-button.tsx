"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    const { data } = await authClient.signOut();
    // Better Auth returns Keycloak's end-session URL, which signs out there too and comes back
    // to /login. Without one, only the app session ended.
    if (data?.url) window.location.href = data.url;
    else router.push("/login");
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className="rounded border px-4 py-2 disabled:opacity-50"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
