export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { ok, fail, body } from "@/lib/api";
import { planWithSensitivity, DEFAULT_ASSUMPTIONS } from "@/lib/plan";
export async function GET() { try { return ok({ assumptions: DEFAULT_ASSUMPTIONS, result: await planWithSensitivity(DEFAULT_ASSUMPTIONS) }); } catch (e) { return fail(e); } }
export async function POST(req: Request) {
  try {
    const b = await body(req);
    const A = { ...DEFAULT_ASSUMPTIONS, ...b, allocation: { ...DEFAULT_ASSUMPTIONS.allocation, ...(b.allocation || {}) } };
    return ok({ assumptions: A, result: await planWithSensitivity(A) });
  } catch (e) { return fail(e); }
}
