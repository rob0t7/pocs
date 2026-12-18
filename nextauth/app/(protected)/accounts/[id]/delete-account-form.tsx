"use client";

import { useActionState } from "react";
import { deleteAccount, type DeleteResult } from "../actions";

export function DeleteAccountForm({ id, etag }: { id: string; etag: string }) {
  const [state, action, pending] = useActionState<DeleteResult | null, FormData>(
    deleteAccount.bind(null, id, etag),
    null,
  );
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-red-600 px-4 py-2 text-white disabled:opacity-50"
      >
        {pending ? "Deleting…" : "Delete account"}
      </button>
      {state?.conflict && (
        <p className="text-red-600">This account changed since you opened it. Reload and try again.</p>
      )}
      {state && !state.ok && !state.conflict && (
        <p className="text-red-600">Delete failed: the Go API answered {state.status}.</p>
      )}
    </form>
  );
}
