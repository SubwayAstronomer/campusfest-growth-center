export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, asofOf, param } from "@/lib/api";
import { trend } from "@/lib/metrics";
export async function GET(req: Request) {
  try { return ok(await trend(asofOf(req), (param(req, "grain") as any) || "week", param(req, "campaign"))); } catch (e) { return fail(e); }
}
