import { Pool } from "pg";

// One pool for the session store. In development, keep it on globalThis so hot reloads
// reuse it instead of opening a new pool each time.
const globalForPool = globalThis as unknown as { authPool?: Pool };

export const pool = globalForPool.authPool ?? createPool();

function createPool() {
  const p = new Pool({ connectionString: process.env.AUTH_DATABASE_URL });
  // An idle connection can drop (Postgres restarted, say). The pool discards it either way;
  // without a listener the error is thrown instead.
  p.on("error", (err) => console.error("session store: idle connection failed:", err.message));
  return p;
}

if (process.env.NODE_ENV !== "production") globalForPool.authPool = pool;
