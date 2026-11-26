export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { listDecisions, createDecision } from "@/lib/ops";
export async function GET() { try { return ok(await listDecisions()); } catch (e) { return fail(e); } }
export async function POST(req: Request) { try { return ok(await createDecision(await body(req)), 201); } catch (e) { return fail(e); } }
