"use client";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

type Ctx = {
  asof: string; setAsof: (d: string) => void;
  version: number; bump: () => void;
  toast: (m: string) => void;
  openTask: (prefill?: any) => void;
  chatOpen: boolean; setChatOpen: (b: boolean) => void;
  ask: (q: string) => void; pendingAsk: string | null; clearAsk: () => void;
};
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export const PRESETS = [
  { label: "Launch +4w", date: "2025-02-15" },
  { label: "Re-plan day", date: "2025-03-15" },
  { label: "Final 10 days", date: "2025-04-01" },
  { label: "Day 1 close", date: "2025-04-12" },
  { label: "Post-event", date: "2025-04-20" },
];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [asof, setAsofS] = useState("2025-04-20");
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [taskPrefill, setTaskPrefill] = useState<any>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);

  useEffect(() => {
    const u = new URL(window.location.href);
    const a = u.searchParams.get("asof");
    if (a && /^\d{4}-\d{2}-\d{2}$/.test(a)) setAsofS(a);
  }, []);
  const setAsof = useCallback((d: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    setAsofS(d);
    const u = new URL(window.location.href); u.searchParams.set("asof", d);
    window.history.replaceState(null, "", u.toString());
  }, []);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); }, []);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const ask = useCallback((q: string) => { setChatOpen(true); setPendingAsk(q); }, []);

  return (
    <C.Provider value={{ asof, setAsof, version, bump, toast, openTask: (p) => setTaskPrefill(p || {}), chatOpen, setChatOpen,
      ask, pendingAsk, clearAsk: () => setPendingAsk(null) }}>
      {children}
      {taskPrefill && <TaskModal prefill={taskPrefill} onClose={() => setTaskPrefill(null)} onSaved={() => { setTaskPrefill(null); bump(); toast("Task saved"); }} />}
      {msg && <div className="toast">{msg}</div>}
    </C.Provider>
  );
}

export function useApi<T = any>(url: string | null, deps: any[] = []) {
  const { version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!url) return;
    let alive = true; setLoading(true);
    fetch(url, { cache: "no-store" }).then(async (r) => {
      const j = await r.json();
      if (!alive) return;
      if (!r.ok) { setError(j.error || r.statusText); setData(null); } else { setError(null); setData(j); }
    }).catch((e) => alive && setError(String(e))).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, version, ...deps]);
  return { data, error, loading };
}

export async function send(url: string, method: string, body?: any) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

export function TaskModal({ prefill, onClose, onSaved }: { prefill: any; onClose: () => void; onSaved: () => void }) {
  const [t, setT] = useState<any>({ title: "", description: "", campaign_id: "", owner_name: "", due_date: "", priority: "medium", status: "todo", rationale: "", ...prefill });
  const [camps, setCamps] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { fetch("/api/campaigns").then((r) => r.json()).then(setCamps).catch(() => {}); }, []);
  const set = (k: string) => (e: any) => setT({ ...t, [k]: e.target.value });
  const save = async () => {
    try {
      const b = { ...t, campaign_id: t.campaign_id || null, due_date: t.due_date || null };
      delete b.id; delete b.campaign_name; delete b.created_at; delete b.updated_at;
      if (prefill.id) await send(`/api/tasks/${prefill.id}`, "PATCH", b); else await send("/api/tasks", "POST", b);
      onSaved();
    } catch (e: any) { setErr(e.message); }
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{prefill.id ? "Edit task" : "New task"}</h2>
        <div className="stack">
          <label className="f">Title<input value={t.title} onChange={set("title")} /></label>
          <label className="f">Description<textarea rows={2} value={t.description || ""} onChange={set("description")} /></label>
          <div className="grid g2">
            <label className="f">Campaign<select value={t.campaign_id || ""} onChange={set("campaign_id")}>
              <option value="">(none)</option>{camps.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_id} {c.campaign_name}</option>)}</select></label>
            <label className="f">Owner<input value={t.owner_name || ""} onChange={set("owner_name")} /></label>
            <label className="f">Due date<input type="date" value={t.due_date || ""} onChange={set("due_date")} /></label>
            <label className="f">Priority<select value={t.priority} onChange={set("priority")}><option>high</option><option>medium</option><option>low</option></select></label>
            <label className="f">Status<select value={t.status} onChange={set("status")}><option>todo</option><option>doing</option><option>blocked</option><option>done</option></select></label>
          </div>
          <label className="f">Rationale / evidence<textarea rows={2} value={t.rationale || ""} onChange={set("rationale")} /></label>
          {err && <div className="alert crit">{err}</div>}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button onClick={onClose}>Cancel</button><button className="primary" onClick={save} disabled={!t.title}>Save task</button>
          </div>
        </div>
      </div>
    </div>
  );
}
