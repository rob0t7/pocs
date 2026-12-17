"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({ provider: "keycloak", callbackURL: "/accounts" });
    // On success the browser is already on its way to Keycloak.
    if (error) {
      setError(error.message ?? "Sign-in failed.");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        {pending ? "Redirecting…" : "Sign in"}
      </button>
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
}
