// Database adapter: Postgres (Supabase) when DATABASE_URL is set, embedded PGlite otherwise.
// Both use $1-style parameters so every query runs unchanged on either engine.
import fs from "node:fs";
import path from "node:path";

type Row = Record<string, any>;
interface Adapter {
  query<T = Row>(text: string, params?: any[]): Promise<T[]>;
  exec(text: string): Promise<void>;
  readOnly<T = Row>(text: string, params?: any[]): Promise<T[]>;
}

const g = globalThis as any;

async function makeAdapter(): Promise<Adapter> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, ssl: "require" });
    return {
      async query(text, params = []) {
        return (await sql.unsafe(text, params)) as any;
      },
      async exec(text) {
        await sql.unsafe(text);
      },
      async readOnly(text, params = []) {
        return (await sql.begin(async (tx: any) => {
          await tx.unsafe("set transaction read only");
          await tx.unsafe("set local statement_timeout = '5s'");
          return tx.unsafe(text, params);
        })) as any;
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".pglite");
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    async query(text, params = []) {
      const r = await db.query(text, params);
      return r.rows as any;
    },
    async exec(text) {
      await db.exec(text);
    },
    async readOnly(text, params = []) {
      return (await db.transaction(async (tx: any) => {
        await tx.query("set transaction read only");
        const r = await tx.query(text, params);
        return r.rows;
      })) as any;
    },
  };
}

export async function db(): Promise<Adapter> {
  if (!g.__cfdb) g.__cfdb = makeAdapter().then(async (a) => { await ensureReady(a); return a; });
  return g.__cfdb;
}

async function ensureReady(a: Adapter) {
  const schema = fs.readFileSync(path.join(process.cwd(), "lib", "schema.sql"), "utf8");
  await a.exec(schema);
  const r = await a.query<{ n: number }>("select count(*)::int as n from campaigns");
  if (!r[0] || r[0].n === 0) {
    const { seedAll } = await import("./seed");
    await seedAll(a);
  }
}

export type { Adapter };
