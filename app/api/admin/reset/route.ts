export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { db } from "@/lib/db";
import { seedAll } from "@/lib/seed";
export async function POST(req: Request) {
  try {
    const b = await body(req);
    const token = process.env.ADMIN_TOKEN;
    if (token ? b.token !== token : b.confirm !== "RESET") return fail(token ? "Admin token required" : "Send {confirm:'RESET'}", 403);
    const a = await db(); const t0 = Date.now(); await a.tx(async (t) => { await t.query("select pg_advisory_xact_lock(424242)"); await seedAll(t); });
    return ok({ ok: true, ms: Date.now() - t0 });
  } catch (e) { return fail(e, 500); }
}
