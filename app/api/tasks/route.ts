export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body, param } from "@/lib/api";
import { listTasks, createTask } from "@/lib/ops";
export async function GET(req: Request) {
  try { return ok(await listTasks({ status: param(req, "status"), campaign_id: param(req, "campaign"), owner: param(req, "owner") })); } catch (e) { return fail(e); }
}
export async function POST(req: Request) { try { return ok(await createTask(await body(req)), 201); } catch (e) { return fail(e); } }
