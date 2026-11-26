export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, asofOf, param } from "@/lib/api";
import { engagementVsAttendance, SIGNALS } from "@/lib/metrics";
export async function GET(req: Request) {
  try {
    const asof = asofOf(req); const c = param(req, "campaign");
    const sig = param(req, "signal");
    if (sig) return ok(await engagementVsAttendance(asof, sig, c));
    const all: any = {};
    for (const s of SIGNALS.filter((x) => x !== "page_visit")) all[s] = await engagementVsAttendance(asof, s, c);
    return ok(all);
  } catch (e) { return fail(e); }
}
