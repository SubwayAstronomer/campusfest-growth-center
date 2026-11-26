export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { updateCampaign } from "@/lib/ops";
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { const { id } = await ctx.params; return ok(await updateCampaign(id, await body(req))); } catch (e) { return fail(e); }
}
