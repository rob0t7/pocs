"use client";

import { useState } from "react";

type Account = { id: string; name: string; version: number };
type Log = { request: string; status: number; etag: string | null };

export function ClientDemo() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [log, setLog] = useState<Log[]>([]);

  async function call(path: string, init?: RequestInit) {
    const res = await fetch(`/api/go${path}`, { cache: "no-store", ...init });
    const ifNoneMatch = new Headers(init?.headers).get("if-none-match");
    const request = `GET ${path}${ifNoneMatch ? ` (If-None-Match: ${ifNoneMatch})` : ""}`;
    setLog((l) => [...l, { request, status: res.status, etag: res.headers.get("etag") }]);
    return res;
  }

  async function loadList() {
    const res = await call("/accounts");
    if (res.ok) setAccounts(((await res.json()) as { items: Account[] }).items);
  }

  // Revalidate one account with the ETag built from the list item's version. Unchanged, Go
  // answers 304 with no body, so the copy we hold is current.
  async function refetch(a: Account) {
    await call(`/accounts/${a.id}`, { headers: { "If-None-Match": `"${a.version}"` } });
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={loadList} className="self-start rounded bg-black px-4 py-2 text-white">
        Load accounts
      </button>
      {accounts && accounts.length === 0 && <p>No accounts yet.</p>}
      {accounts && accounts.length > 0 && (
        <ul className="divide-y rounded border">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center justify-between px-4 py-2">
              <span>
                {a.name} <span className="font-mono text-sm text-zinc-500">v{a.version}</span>
              </span>
              <button type="button" onClick={() => refetch(a)} className="rounded border px-3 py-1">
                Refetch with If-None-Match
              </button>
            </li>
          ))}
        </ul>
      )}
      {log.length > 0 && (
        <table className="font-mono text-sm">
          <thead>
            <tr className="text-left text-zinc-500">
              <th className="pr-4">Request</th>
              <th className="pr-4">Status</th>
              <th>ETag</th>
            </tr>
          </thead>
          <tbody>
            {log.map((l, i) => (
              <tr key={i}>
                <td className="pr-4">{l.request}</td>
                <td className="pr-4" data-testid="status">{l.status}</td>
                <td>{l.etag ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
