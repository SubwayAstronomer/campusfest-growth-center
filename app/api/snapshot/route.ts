export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, asofOf, param } from "@/lib/api";
import { snapshot } from "@/lib/metrics";
export async function GET(req: Request) {
  try { const s = param(req, "show"); return ok(await snapshot(asofOf(req), s ? Number(s) : undefined)); } catch (e) { return fail(e); }
}
