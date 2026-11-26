export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { getTargets } from "@/lib/metrics";
import { addTargetVersion } from "@/lib/ops";
export async function GET() { try { return ok((await getTargets("2099-12-31")).history); } catch (e) { return fail(e); } }
export async function POST(req: Request) { try { return ok(await addTargetVersion(await body(req)), 201); } catch (e) { return fail(e); } }
