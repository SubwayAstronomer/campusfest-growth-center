// Gemini function-calling loop over REST (no SDK dependency).
import { TOOL_DECLARATIONS, runTool } from "./tools";

const API = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta";
const g = globalThis as any;

export function systemPrompt(asof: string, page: string) {
  return `You are the Growth Analyst copilot embedded in the CampusFest Growth Center, used by the festival growth team.
Context: CampusFest 2025 (fictional, two days, 12-13 April 2025). Data covers 2025-01-15 to 2025-04-20. The team is using 2025 results to run and plan the next edition in Bengaluru.
The dashboard date selected by the user is ${asof} (a date means end of that day, IST). The user is on the "${page}" page.

Rules you must follow:
1. Ground every number in a tool result from this conversation. Do not use outside knowledge for campaign facts or invent figures.
2. For any arithmetic beyond reading a value (sums, differences, ratios, percentages, projections) call calculate. Never do mental math.
3. Use as_of = ${asof} unless the user names another date; say which date your answer uses. Before 2025-04-12 attendance is unknown: never use later outcomes for an earlier date.
4. Label what kind of claim you make: "Evidence" (from data, name the tool), "Assumption" (model inputs, benchmarks), or "Unknown" (data cannot answer). If the data cannot support an answer, say so plainly, say what is missing, and say what data would answer it. Call get_data_coverage when unsure whether data exists. Do not guess.
5. Definitions: verified visitor = distinct external person with admitted+verified check-in; registrations = distinct external people with a registration; attribution = registration source campaign (single-touch only in this data); walk-ins are unattributed; cost per verified visitor = net spend / attributed verified visitors. Daily impressions, clicks, sessions, starts and reach are anonymous event counts, not people: never treat summed reach as unique people.
6. Relationships between engagement, campaigns and attendance are observational, not causal. There were no holdouts or experiments.
7. When asked what to do, give a clear scale/change/stop call with the threshold rule and numbers from diagnose_campaigns, then the biggest risk. Offer to turn it into a task.
8. To create a task or change a campaign, call propose_task or propose_campaign_change. These only create a proposal; the user confirms it in the UI. Never say a task was created or a campaign changed unless a later message says the user confirmed it.
9. Resolve follow-up references ("that one", "the second campaign", "what about last week") from the conversation.
10. Style: answer first in one or two sentences, then the supporting numbers (a compact markdown table when comparing), then caveats. Use INR with the rupee sign. Keep it under about 220 words unless the user asks for depth.`;
}

async function pickModel(key: string): Promise<string> {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL;
  if (g.__gmodel) return g.__gmodel;
  try {
    const r = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
    const j: any = await r.json();
    const names: string[] = (j.models || [])
      .filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m: any) => String(m.name).replace("models/", ""));
    const ver = (s: string) => Number((s.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
    const stable = names.filter((s) => /^gemini-[\d.]+-flash$/.test(s)).sort((a, b) => ver(b) - ver(a));
    const any = names.filter((s) => /^gemini-[\d.]+-flash/.test(s) && !/image|tts|audio|live|lite/.test(s)).sort((a, b) => ver(b) - ver(a));
    g.__gmodel = stable[0] || any[0] || "gemini-2.5-flash";
  } catch {
    g.__gmodel = "gemini-2.5-flash";
  }
  return g.__gmodel;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ToolTrace = { name: string; args: any; ok: boolean; summary: string; ms: number };

function summarize(name: string, out: any): string {
  try {
    if (name === "calculate") return `${out.expression} = ${out.result}`;
    if (name === "query_data") return `${out.row_count} rows`;
    if (name === "get_campaign_metrics") return `${out.campaigns.length} campaign rows as of ${out.as_of}`;
    if (name === "get_trend") return `${out.series.length} ${out.grain}s, ${out.campaign_id}`;
    if (name === "get_overview") return `snapshot ${out.asof}`;
    if (name.startsWith("propose_")) return "proposal drafted";
    return "ok";
  } catch { return "ok"; }
}

export async function chat(history: ChatTurn[], asof: string, page: string) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { text: "The AI copilot is not configured (GEMINI_API_KEY missing). All dashboards still work.", traces: [], proposals: [], model: null };
  const model = await pickModel(key);
  const contents: any[] = history.slice(-16).map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] }));
  const traces: ToolTrace[] = [];
  const proposals: any[] = [];
  for (let step = 0; step < 10; step++) {
    const res = await fetch(`${API}/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(asof, page) }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        generationConfig: { temperature: 0.1 },
      }),
    });
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = j?.error?.message || res.statusText;
      if (res.status === 429) return { text: `The AI model is rate-limited right now (free tier). Please retry in a minute. Details: ${msg}`, traces, proposals, model };
      return { text: `AI model error (${res.status}): ${msg}`, traces, proposals, model };
    }
    const cand = j.candidates?.[0];
    const content = cand?.content;
    if (!content?.parts?.length) {
      return { text: "I could not produce an answer for that. Please rephrase the question.", traces, proposals, model };
    }
    contents.push(content); // keep parts verbatim (preserves thought signatures)
    const calls = content.parts.filter((p: any) => p.functionCall);
    if (!calls.length) {
      const text = content.parts.filter((p: any) => typeof p.text === "string" && !p.thought).map((p: any) => p.text).join("").trim();
      return { text: text || "(no answer)", traces, proposals, model };
    }
    const responses: any[] = [];
    for (const p of calls) {
      const { name, args } = p.functionCall;
      const t0 = Date.now();
      let out: any; let okv = true;
      try { out = await runTool(name, args || {}, { asof }); }
      catch (e: any) { okv = false; out = { error: e?.message || String(e) }; }
      if (okv && out?.proposal) proposals.push(out.proposal);
      traces.push({ name, args: args || {}, ok: okv, summary: okv ? summarize(name, out) : out.error, ms: Date.now() - t0 });
      responses.push({ functionResponse: { name, response: { result: JSON.parse(JSON.stringify(out ?? null)) } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  return { text: "I stopped after too many analysis steps. Try a narrower question.", traces, proposals, model };
}
