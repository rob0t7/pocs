// Creates or updates Better Auth's tables in the session store.
// Run with: pnpm auth:migrate
//
// Better Auth 1.7 doesn't ship its CLI, and the separate @better-auth/cli package lags behind
// it, so this calls the installed version's own migration code. The schema comes from the
// options below: keep any option that adds tables or fields (plugins, additionalFields) in step
// with lib/auth.ts. genericOAuth adds none.
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.AUTH_DATABASE_URL });
try {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database: pool });
  if (toBeCreated.length === 0 && toBeAdded.length === 0) {
    console.log("Better Auth tables are up to date.");
  } else {
    for (const t of toBeCreated) console.log(`create table ${t.table}`);
    for (const t of toBeAdded) console.log(`add to ${t.table}: ${Object.keys(t.fields).join(", ")}`);
    await runMigrations();
    console.log("Done.");
  }
} finally {
  await pool.end();
}
