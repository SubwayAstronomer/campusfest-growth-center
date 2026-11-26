"use client";
import React, { useState } from "react";
import { useApp, useApi, send } from "@/components/ctx";
import { fmt, Loading, ErrorBox } from "@/components/ui";

const NUM = ["impressions", "clicks", "landing_page_sessions", "registration_starts", "marketing_spend_inr"];

function Cell({ row, k, onSave }: { row: any; k: string; onSave: (id: string, k: string, v: number) => void }) {
  return <input type="number" defaultValue={row[k]} key={`${row.activity_id}-${k}-${row[k]}`} style={{ width: 86, textAlign: "right" }}
    onBlur={(e) => { const v = Number(e.target.value); if (v !== Number(row[k])) onSave(row.activity_id, k, v); }} />;
}

export default function Data() {
  const { bump, toast } = useApp();
  const [camp, setCamp] = useState("");
  const daily = useApi<any[]>(`/api/data/daily?limit=600${camp ? `&campaign=${camp}` : ""}`);
  const camps = useApi<any[]>(`/api/campaigns`);
  const targets = useApi<any[]>(`/api/data/targets`);
  const changes = useApi<any[]>(`/api/changes`);
  const [nr, setNr] = useState<any>({ campaign_id: "C01", activity_date: "2025-04-05", impressions: 0, clicks: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0 });
  const [nt, setNt] = useState<any>({ target_version: "", effective_at: "2025-04-01", identified_external_people_goal: 3600, registration_goal: 3200, unique_external_visitors_goal: 2200, marketing_budget_inr: 300000 });

  const save = async (id: string, k: string, v: number) => { try { await send(`/api/data/daily/${id}`, "PATCH", { [k]: v }); bump(); toast(`Saved ${k} on ${id}; analytics updated`); } catch (e: any) { toast(e.message); } };
  const reset = async () => {
    const tok = prompt("Reset ALL data (source tables, tasks, decisions) to the original dataset? Type RESET (or the admin token) to confirm.");
    if (!tok) return;
    try { const r = await send("/api/admin/reset", "POST", { confirm: tok, token: tok }); bump(); toast(`Original data restored in ${r.ms} ms`); } catch (e: any) { toast(e.message); }
  };

  return (
    <div className="stack">
      <div className="between"><div><h1>Data</h1><div className="muted small">Edit the underlying source data; every chart, call and AI answer recomputes from it. All edits are logged below.</div></div>
        <button className="danger" onClick={reset}>Reset to original dataset</button></div>

      <div className="card">
        <div className="between"><h2>Daily marketing (anonymous platform counts and net spend)</h2>
          <select value={camp} onChange={(e) => setCamp(e.target.value)}><option value="">All campaigns</option>{(camps.data || []).map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_id} {c.campaign_name}</option>)}</select></div>
        <div className="row" style={{ margin: "6px 0 10px", padding: 8, background: "#fafafa", borderRadius: 8 }}>
          <b className="small">Add row:</b>
          <select value={nr.campaign_id} onChange={(e) => setNr({ ...nr, campaign_id: e.target.value })}>{(camps.data || []).map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_id}</option>)}</select>
          <input type="date" value={nr.activity_date} onChange={(e) => setNr({ ...nr, activity_date: e.target.value })} />
          {NUM.map((k) => <input key={k} type="number" placeholder={k} title={k} style={{ width: 96 }} value={nr[k]} onChange={(e) => setNr({ ...nr, [k]: Number(e.target.value) })} />)}
          <button className="primary" onClick={async () => { try { await send("/api/data/daily", "POST", nr); bump(); toast("Row added"); } catch (e: any) { toast(e.message); } }}>Add</button>
          <span className="tiny">fields: {NUM.join(", ")}</span>
        </div>
        {daily.error && <ErrorBox e={daily.error} />}
        {!daily.data ? <Loading /> : (
          <div className="scroll"><table className="t"><thead><tr><th>Date</th><th>Campaign</th>{NUM.map((k) => <th key={k} className="r">{k.replace(/_/g, " ")}</th>)}<th>ID</th><th></th></tr></thead>
            <tbody>{daily.data.map((r: any) => (
              <tr key={r.activity_id}><td>{r.activity_date}</td><td className="small">{r.campaign_name}</td>
                {NUM.map((k) => <td key={k} className="r"><Cell row={r} k={k} onSave={save} /></td>)}
                <td className="tiny">{r.activity_id}</td>
                <td><button className="ghost small" style={{ color: "var(--crit-ink)" }} onClick={async () => { if (!confirm(`Delete ${r.activity_id}?`)) return; await send(`/api/data/daily/${r.activity_id}`, "DELETE"); bump(); toast("Row deleted"); }}>Delete</button></td></tr>
            ))}</tbody></table></div>
        )}
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Target versions</h2>
          {!targets.data ? <Loading /> : (
            <table className="t"><thead><tr><th>Version</th><th>Effective</th><th className="r">Identified</th><th className="r">Registrations</th><th className="r">Visitors</th><th className="r">Budget</th></tr></thead>
              <tbody>{targets.data.map((t: any) => (<tr key={t.target_version}><td>{t.target_version}</td><td className="small">{new Date(t.effective_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="r">{fmt.n(t.identified_external_people_goal)}</td><td className="r">{fmt.n(t.registration_goal)}</td><td className="r">{fmt.n(t.unique_external_visitors_goal)}</td><td className="r">{fmt.inr(t.marketing_budget_inr)}</td></tr>))}</tbody></table>
          )}
          <div className="grid g3" style={{ marginTop: 10 }}>
            {Object.keys(nt).map((k) => <label className="f" key={k}>{k.replace(/_/g, " ")}<input type={k === "effective_at" ? "date" : k === "target_version" ? "text" : "number"} value={nt[k]} onChange={(e) => setNt({ ...nt, [k]: k === "effective_at" || k === "target_version" ? e.target.value : Number(e.target.value) })} /></label>)}
          </div>
          <button style={{ marginTop: 8 }} className="primary" disabled={!nt.target_version} onClick={async () => { try { await send("/api/data/targets", "POST", nt); bump(); toast("Target version added; it applies from its effective date"); } catch (e: any) { toast(e.message); } }}>Add target version</button>
        </div>
        <div className="card">
          <h2>Change log</h2>
          {!changes.data ? <Loading /> : (
            <div className="scroll" style={{ maxHeight: 360 }}><table className="t"><thead><tr><th>When</th><th>Entity</th><th>Action</th><th>Detail</th></tr></thead>
              <tbody>{changes.data.map((c: any) => (<tr key={c.id}><td className="tiny">{new Date(c.created_at).toLocaleString("en-IN")}</td><td className="small">{c.entity} {c.entity_id}</td><td className="small">{c.action}</td>
                <td className="tiny">{JSON.stringify(c.detail).slice(0, 140)}</td></tr>))}</tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}
