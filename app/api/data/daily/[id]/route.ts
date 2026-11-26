export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { upsertDaily, deleteDaily } from "@/lib/ops";
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { const { id } = await ctx.params; return ok(await upsertDaily(await body(req), id)); } catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { const { id } = await ctx.params; return ok(await deleteDaily(id)); } catch (e) { return fail(e); }
}
