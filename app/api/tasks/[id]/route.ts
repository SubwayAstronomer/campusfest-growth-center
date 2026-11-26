export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { updateTask, deleteTask } from "@/lib/ops";
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { const { id } = await ctx.params; return ok(await updateTask(Number(id), await body(req))); } catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { const { id } = await ctx.params; return ok(await deleteTask(Number(id))); } catch (e) { return fail(e); }
}
