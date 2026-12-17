import { Pool } from "pg";

// One pool for the session store. In development, keep it on globalThis so hot reloads
// reuse it instead of opening a new pool each time.
const globalForPool = globalThis as unknown as { authPool?: Pool };

export const pool =
  globalForPool.authPool ?? new Pool({ connectionString: process.env.AUTH_DATABASE_URL });

if (process.env.NODE_ENV !== "production") globalForPool.authPool = pool;
