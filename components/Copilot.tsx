"use client";
import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useApp, send } from "./ctx";

type Msg = { role: "user" | "assistant"; content: string; traces?: any[]; proposals?: any[]; model?: string | null; asof?: string };

function esc(s: string) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function inline(s: string) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<i>$2</i>");
}
export function md(src: string) {
  const lines = src.replace(/\r/g, "").split("\n");
  const out: string[] = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|[\s:\-|]+\|\s*$/.test(lines[i + 1])) {
      const cells = (x: string) => x.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(l); i += 2; const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push(`<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, "")); i++; }
      out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`); continue;
    }
    if (/^\s*\d+\.\s+/.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, "")); i++; }
      out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`); continue;
    }
    if (/^#{1,4}\s/.test(l)) { out.push(`<p><b>${inline(l.replace(/^#+\s/, ""))}</b></p>`); i++; continue; }
    if (l.trim()) out.push(`<p>${inline(l)}</p>`);
    i++;
  }
  return out.join("");
}

const SUGGEST = [
  "Which campaigns should we scale, change or stop, and why?",
  "Where is the biggest bottleneck in the funnel?",
  "Were we on track for the visitor goal on 15 March?",
  "Did the nurture emails improve attendance?",
  "What was the attendance of female students?",
];

export default function Copilot() {
  const { asof, bump, toast, setChatOpen, pendingAsk, clearAsk, openTask } = useApp();
  const path = usePathname();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { try { const s = localStorage.getItem("cf-chat"); if (s) setMsgs(JSON.parse(s)); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("cf-chat", JSON.stringify(msgs.slice(-40))); } catch {} box.current?.scrollTo(0, 1e9); }, [msgs]);
  useEffect(() => { if (pendingAsk && !busy) { const q = pendingAsk; clearAsk(); ask(q); } /* eslint-disable-next-line */ }, [pendingAsk]);

  async function ask(q: string, base?: Msg[]) {
    if (!q.trim() || busy) return;
    const next = [...(base || msgs), { role: "user" as const, content: q.trim() }];
    setMsgs(next); setInput(""); setBusy(true);
    try {
      const r = await send("/api/chat", "POST", { messages: next.map(({ role, content }) => ({ role, content })), asof, page: path || "/" });
      setMsgs([...next, { role: "assistant", content: r.text, traces: r.traces, proposals: r.proposals, model: r.model, asof }]);
    } catch (e: any) {
      setMsgs([...next, { role: "assistant", content: `Request failed: ${e.message}` }]);
    } finally { setBusy(false); }
  }

  async function confirm(p: any, key: string) {
    try {
      let note = "";
      if (p.kind === "task") {
        const r = await send("/api/tasks", "POST", { title: p.title, description: p.description, campaign_id: p.campaign_id, owner_name: p.owner_name,
          due_date: p.due_date, priority: p.priority, rationale: p.rationale, source: "copilot" });
        note = `[System note: the user confirmed the proposal. Task #${r.id} "${p.title}" was created.]`;
      } else {
        await send("/api/decisions", "POST", { campaign_id: p.campaign_id, decision: p.decision, rationale: p.rationale, source: "copilot", evidence: { asof } });
        if (p.budget_inr !== null && p.budget_inr !== undefined) await send(`/api/campaigns/${p.campaign_id}`, "PATCH", { budget_inr: p.budget_inr });
        note = `[System note: the user confirmed: campaign ${p.campaign_id} decision "${p.decision}" logged${p.budget_inr != null ? `, planned budget set to ${p.budget_inr}` : ""}.]`;
      }
      setDone({ ...done, [key]: "confirmed" });
      setMsgs((m) => [...m, { role: "user", content: note }]);
      bump(); toast(p.kind === "task" ? "Task created" : "Decision logged");
    } catch (e: any) { toast(`Failed: ${e.message}`); }
  }

  return (
    <aside className="chat" aria-label="AI Growth Analyst">
      <div className="chat-h between">
        <div><b>AI Growth Analyst</b><div className="tiny">Answers from live app data as of {asof}. Every number comes from a tool call.</div></div>
        <div className="row">
          <button className="ghost small" onClick={() => { setMsgs([]); setDone({}); }}>Clear</button>
          <button className="ghost small" onClick={() => setChatOpen(false)} aria-label="Close copilot">{"\u2715"}</button>
        </div>
      </div>
      <div className="chat-b" ref={box}>
        {!msgs.length && (
          <div className="muted small">
            <p>Ask about performance, bottlenecks, targets, the 2026 plan, or tasks. I will say when the data cannot answer.</p>
            <div className="suggest">{SUGGEST.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => m.content.startsWith("[System note") ? (
          <div key={i} className="tiny" style={{ margin: "-4px 0 10px" }}>{"\u2713"} {m.content.replace(/^\[System note: |\]$/g, "")}</div>
        ) : (
          <div key={i} className={`msg ${m.role}`}>
            <div className="bubble" dangerouslySetInnerHTML={{ __html: m.role === "assistant" ? md(m.content) : esc(m.content) }} />
            {m.proposals?.map((p, j) => {
              const key = `${i}-${j}`;
              return (
                <div key={key} className="proposal">
                  <div className="between"><b>{p.kind === "task" ? "Proposed task" : `Proposed decision: ${p.decision}`}</b><span className="badge b-info">needs your OK</span></div>
                  {p.kind === "task" ? (
                    <div className="small" style={{ marginTop: 4 }}>
                      <div><b>{p.title}</b></div>{p.description && <div>{p.description}</div>}
                      <div className="tiny">{[p.campaign_id, p.owner_name, p.due_date, p.priority].filter(Boolean).join(" / ")}</div>
                      <div className="tiny">Why: {p.rationale}</div>
                    </div>
                  ) : (
                    <div className="small" style={{ marginTop: 4 }}>
                      <div>{p.campaign_id}{p.budget_inr != null ? ` / new planned budget \u20B9${Number(p.budget_inr).toLocaleString("en-IN")}` : ""}</div>
                      <div className="tiny">Why: {p.rationale}</div>
                    </div>
                  )}
                  <div className="row" style={{ marginTop: 6 }}>
                    {done[key] ? <span className="tiny">{"\u2713"} {done[key]}</span> : <>
                      <button className="primary" onClick={() => confirm(p, key)}>Confirm</button>
                      {p.kind === "task" && <button onClick={() => { openTask({ ...p, status: "todo" }); setDone({ ...done, [key]: "opened in editor" }); }}>Edit first</button>}
                      <button onClick={() => { setDone({ ...done, [key]: "dismissed" }); setMsgs((mm) => [...mm, { role: "user", content: "[System note: the user dismissed the proposal.]" }]); }}>Dismiss</button>
                    </>}
                  </div>
                </div>
              );
            })}
            {m.traces && m.traces.length > 0 && (
              <details className="trace"><summary>{m.traces.length} tool call{m.traces.length > 1 ? "s" : ""}{m.asof ? ` / as of ${m.asof}` : ""}{m.model ? ` / ${m.model}` : ""}</summary>
                <ul>{m.traces.map((t: any, k: number) => <li key={k}><code>{t.name}</code> {Object.keys(t.args || {}).length ? <span>{JSON.stringify(t.args).slice(0, 160)}</span> : null} {"\u2192"} {t.ok ? t.summary : <span style={{ color: "var(--crit-ink)" }}>{t.summary}</span>}</li>)}</ul>
              </details>
            )}
          </div>
        ))}
        {busy && <div className="muted small">Analysing<span className="dots" /></div>}
      </div>
      <div className="chat-f">
        <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="row" style={{ flexWrap: "nowrap" }}>
          <input style={{ flex: 1 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask the growth analyst..." disabled={busy} />
          <button className="primary" disabled={busy || !input.trim()}>Ask</button>
        </form>
      </div>
    </aside>
  );
}
