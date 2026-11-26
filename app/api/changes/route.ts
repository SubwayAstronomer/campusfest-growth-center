export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail } from "@/lib/api";
import { listChanges } from "@/lib/ops";
export async function GET() { try { return ok(await listChanges()); } catch (e) { return fail(e); } }
