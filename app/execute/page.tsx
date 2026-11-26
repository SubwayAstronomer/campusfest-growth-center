"use client";
import React, { useState } from "react";
import { useApp, useApi, send } from "@/components/ctx";
import { Loading, ErrorBox, Verdict } from "@/components/ui";

const COLS = ["todo", "doing", "blocked", "done"];

export default function Execute() {
  const { openTask, bump, toast, ask } = useApp();
  const [owner, setOwner] = useState("");
  const [camp, setCamp] = useState("");
  const tasks = useApi<any[]>(`/api/tasks?${new URLSearchParams({ ...(owner ? { owner } : {}), ...(camp ? { campaign: camp } : {}) })}`);
  const decisions = useApi<any[]>(`/api/decisions`);
  const camps = useApi<any[]>(`/api/campaigns`);
  if (tasks.error) return <ErrorBox e={tasks.error} />;
  const move = async (t: any, status: string) => { try { await send(`/api/tasks/${t.id}`, "PATCH", { status }); bump(); } catch (e: any) { toast(e.message); } };
  const del = async (t: any) => { if (!confirm(`Delete task "${t.title}"?`)) return; try { await send(`/api/tasks/${t.id}`, "DELETE"); bump(); toast("Task deleted"); } catch (e: any) { toast(e.message); } };
  const today = new Date().toISOString().slice(0, 10);
  const owners = Array.from(new Set((camps.data || []).map((c: any) => c.owner_name).filter(Boolean)));

  return (
    <div className="stack">
      <div className="between"><div><h1>Tasks & Decisions</h1><div className="muted small">Execution layer. Tasks created from alerts, campaign rows or the AI analyst land here; every change is saved.</div></div>
        <div className="row">
          <select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">All owners</option>{owners.map((o: any) => <option key={o}>{o}</option>)}</select>
          <select value={camp} onChange={(e) => setCamp(e.target.value)}><option value="">All campaigns</option>{(camps.data || []).map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select>
          <button onClick={() => ask("Summarise open tasks by owner and flag anything overdue or missing for the campaigns we flagged to stop or change.")}>Ask AI for a status brief</button>
          <button className="primary" onClick={() => openTask({})}>+ New task</button>
        </div></div>
      {!tasks.data ? <Loading what="tasks" /> : (
        <div className="kanban">
          {COLS.map((col) => (
            <div className="col" key={col}>
              <div className="between"><b style={{ textTransform: "capitalize" }}>{col}</b><span className="tiny">{tasks.data!.filter((t) => t.status === col).length}</span></div>
              {tasks.data!.filter((t) => t.status === col).map((t) => (
                <div className="task" key={t.id}>
                  <div className="between"><span className="ttl">{t.title}</span><span className={`badge ${t.priority === "high" ? "b-stop" : t.priority === "medium" ? "b-change" : "b-keep"}`}>{t.priority}</span></div>
                  {t.description && <div className="small muted" style={{ marginTop: 3 }}>{t.description}</div>}
                  <div className="tiny" style={{ marginTop: 4 }}>
                    {[t.campaign_name, t.owner_name, t.due_date ? `due ${t.due_date}` : null].filter(Boolean).join(" / ")}
                    {t.due_date && t.due_date < today && t.status !== "done" && <b style={{ color: "var(--crit-ink)" }}> / overdue</b>}
                    {t.source !== "manual" && <span className="tag" style={{ marginLeft: 6 }}>{t.source}</span>}
                  </div>
                  {t.rationale && <div className="tiny" style={{ marginTop: 3 }}>Why: {t.rationale}</div>}
                  <div className="row" style={{ marginTop: 6 }}>
                    <select value={t.status} onChange={(e) => move(t, e.target.value)} aria-label="Move task">{COLS.map((c) => <option key={c}>{c}</option>)}</select>
                    <button className="ghost small" onClick={() => openTask(t)}>Edit</button>
                    <button className="ghost small" style={{ color: "var(--crit-ink)" }} onClick={() => del(t)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h2>Decision log</h2>
        {!decisions.data ? <Loading /> : decisions.data.length === 0 ? <div className="muted small">No decisions logged yet. Use "Decide" on the Campaigns page or confirm a proposal from the AI analyst.</div> : (
          <table className="t"><thead><tr><th>When</th><th>Campaign</th><th>Decision</th><th>Rationale</th><th>Source</th></tr></thead>
            <tbody>{decisions.data.map((d: any) => (<tr key={d.id}><td className="small">{new Date(d.created_at).toLocaleString("en-IN")}</td><td>{d.campaign_name || "-"}</td>
              <td><Verdict v={d.decision} /></td><td className="small">{d.rationale}</td><td className="small">{d.source}</td></tr>))}</tbody></table>
        )}
      </div>
    </div>
  );
}
