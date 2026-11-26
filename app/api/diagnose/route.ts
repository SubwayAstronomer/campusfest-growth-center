export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, asofOf } from "@/lib/api";
import { diagnose } from "@/lib/metrics";
export async function GET(req: Request) { try { return ok(await diagnose(asofOf(req))); } catch (e) { return fail(e); } }
