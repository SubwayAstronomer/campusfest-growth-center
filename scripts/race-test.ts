// Simulates 4 serverless cold starts racing on an empty Postgres database.
import postgres from "postgres";
(async () => {
  const sql = postgres(process.env.DATABASE_URL!, { ssl: false, onnotice: () => {} });
  await sql.unsafe("drop schema public cascade; create schema public;"); await sql.end();
  const mods = await Promise.all([0, 1, 2, 3].map(async (i) => { const m = await import(`../lib/db.ts?racer=${i}`); return m; }));
  const counts = await Promise.all(mods.map(async (m, i) => { (globalThis as any).__cfdb = undefined; const a = await m.db(); const r = await a.query("select count(*)::int n from people"); return r[0].n; }));
  console.log("people per racer", counts);
  process.exit(0);
})();
