import { NextResponse } from "next/server";
import { DEFAULT_ASOF } from "./metrics";

export function ok(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}
export function fail(e: any, status = 400) {
  const msg = e?.message || String(e);
  return NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });
}
export function asofOf(req: Request) {
  const u = new URL(req.url);
  const a = u.searchParams.get("asof") || DEFAULT_ASOF;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a)) throw new Error("asof must be YYYY-MM-DD");
  return a;
}
export function param(req: Request, k: string) {
  return new URL(req.url).searchParams.get(k);
}
export async function body(req: Request) {
  try { return await req.json(); } catch { return {}; }
}
