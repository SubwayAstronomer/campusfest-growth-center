// Database adapter: Postgres (Supabase) when DATABASE_URL is set, embedded PGlite otherwise.
// Both use $1-style parameters so every query runs unchanged on either engine.
import fs from "node:fs";
import path from "node:path";

type Row = Record<string, any>;
interface Adapter {
  query<T = Row>(text: string, params?: any[]): Promise<T[]>;
  exec(text: string): Promise<void>;
  readOnly<T = Row>(text: string, params?: any[]): Promise<T[]>;
  tx<T>(fn: (t: Adapter) => Promise<T>): Promise<T>;
}

const g = globalThis as any;

async function makeAdapter(): Promise<Adapter> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const local = /localhost|127\.0\.0\.1|sslmode=disable/.test(url);
    const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, ssl: local ? false : "require", onnotice: () => {} });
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
      async tx(fn) {
        return (await sql.begin(async (t: any) => {
          const inner: any = {
            query: async (text: string, params: any[] = []) => t.unsafe(text, params),
            exec: async (text: string) => { await t.unsafe(text); },
            readOnly: async (text: string, params: any[] = []) => t.unsafe(text, params),
            tx: async (f: any) => f(inner),
          };
          return fn(inner);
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
    async tx(fn) {
      return (await db.transaction(async (t: any) => {
        const inner: any = {
          query: async (text: string, params: any[] = []) => (await t.query(text, params)).rows,
          exec: async (text: string) => { await t.exec(text); },
          readOnly: async (text: string, params: any[] = []) => (await t.query(text, params)).rows,
          tx: async (f: any) => f(inner),
        };
        return fn(inner);
      })) as any;
    },
  };
}

export async function db(): Promise<Adapter> {
  if (!g.__cfdb) g.__cfdb = makeAdapter().then(async (a) => { await ensureReady(a); return a; });
  return g.__cfdb;
}

// Schema + first-time seed run in one transaction under an advisory lock, so concurrent
// cold starts on serverless cannot seed twice or race on CREATE TABLE.
async function ensureReady(a: Adapter) {
  const schema = fs.readFileSync(path.join(process.cwd(), "lib", "schema.sql"), "utf8");
  const quick = await a.query<{ ok: boolean }>(`select to_regclass('public.settings') is not null as ok`).catch(() => [{ ok: false }]);
  if (quick[0]?.ok) {
    const r = await a.query<{ n: number }>("select count(*)::int as n from campaigns");
    if (r[0]?.n > 0) return;
  }
  await a.tx(async (t) => {
    await t.query("select pg_advisory_xact_lock(424242)");
    await t.exec(schema);
    const r = await t.query<{ n: number }>("select count(*)::int as n from campaigns");
    if (!r[0] || r[0].n === 0) {
      const { seedAll } = await import("./seed");
      await seedAll(t);
    }
  });
}

export type { Adapter };
