export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body, param } from "@/lib/api";
import { listDaily, upsertDaily } from "@/lib/ops";
export async function GET(req: Request) { try { return ok(await listDaily(param(req, "campaign"), Number(param(req, "limit") || 500))); } catch (e) { return fail(e); } }
export async function POST(req: Request) { try { return ok(await upsertDaily(await body(req)), 201); } catch (e) { return fail(e); } }
