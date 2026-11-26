export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
import { ok, fail, body } from "@/lib/api";
import { chat } from "@/lib/copilot/gemini";
export async function POST(req: Request) {
  try {
    const b = await body(req);
    const history = Array.isArray(b.messages) ? b.messages.filter((m: any) => m && typeof m.content === "string").slice(-16) : [];
    if (!history.length) return fail("messages required");
    const asof = /^\d{4}-\d{2}-\d{2}$/.test(b.asof || "") ? b.asof : "2025-04-20";
    return ok(await chat(history, asof, String(b.page || "overview")));
  } catch (e) { return fail(e, 500); }
}
