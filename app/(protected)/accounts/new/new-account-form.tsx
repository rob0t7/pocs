"use client";

import { useActionState } from "react";
import { createAccount, type CreateResult } from "../actions";

export function NewAccountForm() {
  const [state, action, pending] = useActionState<CreateResult, FormData>(createAccount, null);
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <label className="flex flex-col gap-1">
        Name
        <input name="name" required maxLength={255} className="rounded border px-2 py-1" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create"}
      </button>
      {state?.error && <p className="text-red-600">{state.error}</p>}
    </form>
  );
}
