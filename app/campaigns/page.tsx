"use client";
import React, { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useApp, useApi, send } from "@/components/ctx";
import { fmt, Loading, ErrorBox, Verdict, Status, Dot, colorFor } from "@/components/ui";

const STATUSES = ["active", "scaling", "testing", "paused", "stopped"];

function Drill({ id, asof }: { id: string; asof: string }) {
  const t = useApi<any[]>(`/api/trend?asof=${asof}&grain=week&campaign=${id}`);
  if (!t.data) return <Loading />;
  const data = t.data.map((r: any) => ({ ...r, week: r.period.slice(5), id_per_1k: r.spend > 0 ? Number(((r.identified / r.spend) * 1000).toFixed(1)) : null }));
  return (
    <div className="grid g2" style={{ padding: "6px 0 10px" }}>
      <div><div className="small muted">Weekly identified people and registrations</div>
        <ResponsiveContainer width="100%" height={170}><LineChart data={data}><CartesianGrid stroke="#e7e7e7" vertical={false} />
          <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="#c2c2c2" /><YAxis tick={{ fontSize: 11 }} stroke="#c2c2c2" width={36} /><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
          <Line dataKey="identified" name="Identified" stroke="#257de0" strokeWidth={2} /><Line dataKey="registrations" name="Registrations" stroke="#f47230" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
      <div><div className="small muted">Identified people per {"₹"}1k spent (fatigue / compounding check)</div>
        <ResponsiveContainer width="100%" height={170}><LineChart data={data}><CartesianGrid stroke="#e7e7e7" vertical={false} />
          <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="#c2c2c2" /><YAxis tick={{ fontSize: 11 }} stroke="#c2c2c2" width={36} /><Tooltip />
          <Line dataKey="id_per_1k" name="Identified per Rs 1k" stroke="#257de0" strokeWidth={2} connectNulls /></LineChart></ResponsiveContainer></div>
    </div>
  );
}

export default function Campaigns() {
  const { asof, bump, toast, openTask, ask } = useApp();
  const s = useApi<any>(`/api/snapshot?asof=${asof}`);
  const d = useApi<any>(`/api/diagnose?asof=${asof}`);
  const [open, setOpen] = useState<string | null>(null);
  const [decide, setDecide] = useState<any>(null);
  const [adding, setAdding] = useState<any>(null);
  if (s.error) return <ErrorBox e={s.error} />;
  if (!s.data) return <Loading what="campaigns" />;
  const started = s.data.event_started;
  const verdict = (id: string) => d.data?.campaigns.find((c: any) => c.campaign_id === id);

  const patch = async (id: string, b: any) => { try { await send(`/api/campaigns/${id}`, "PATCH", b); bump(); toast("Campaign updated"); } catch (e: any) { toast(e.message); } };

  return (
    <div className="stack">
      <div className="between"><div><h1>Campaigns</h1><div className="muted small">Funnel per campaign as of {asof}. Edit status and planned budget inline; every change is saved and logged.</div></div>
        <button className="primary" onClick={() => setAdding({ campaign_name: "", channel: "", owner_name: "", budget_inr: 0, status: "testing" })}>+ New campaign</button></div>
      <div className="card" style={{ padding: 0 }}>
        <div className="scroll" style={{ maxHeight: "none" }}>
          <table className="t compact">
            <thead><tr><th>Campaign</th><th>Status</th><th className="r">Planned budget</th><th className="r">Spend</th><th className="r">Identified</th><th className="r">Registered</th>
              <th className="r">Confirmed</th><th className="r">Visitors</th><th className="r">Show rate</th><th className="r">Cost / reg</th><th className="r">Cost / visitor</th><th className="r">Opt-out</th><th>Call</th><th></th></tr></thead>
            <tbody>
              {s.data.campaigns.map((c: any) => {
                const v = verdict(c.campaign_id);
                return (
                  <React.Fragment key={c.campaign_id}>
                    <tr>
                      <td className="name"><button className="ghost" style={{ padding: 0, color: "var(--ink)", fontWeight: 600 }} onClick={() => setOpen(open === c.campaign_id ? null : c.campaign_id)}>
                        <Dot c={colorFor(c.campaign_id)} />{c.campaign_name} {open === c.campaign_id ? "▴" : "▾"}</button>
                        <div className="tiny">{c.campaign_id} / {c.channel} / {c.owner_name}</div></td>
                      <td><select value={c.plan_status} onChange={(e) => patch(c.campaign_id, { status: e.target.value })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></td>
                      <td className="r"><input style={{ width: 90, textAlign: "right" }} defaultValue={c.budget_inr ?? ""} key={`${c.campaign_id}-${c.budget_inr}`}
                        onBlur={(e) => { const nv = e.target.value === "" ? null : Number(e.target.value); if (nv !== c.budget_inr) patch(c.campaign_id, { budget_inr: nv }); }} />
                        <div className="tiny">{c.budget_used !== null ? `${fmt.pct(c.budget_used, 0)} used` : ""}</div></td>
                      <td className="r">{fmt.inr(c.spend_inr)}</td><td className="r">{fmt.n(c.identified_people)}</td><td className="r">{fmt.n(c.registered_people)}</td>
                      <td className="r">{fmt.n(c.confirmed_people)}</td><td className="r">{started ? fmt.n(c.verified_visitors) : "-"}</td>
                      <td className="r">{started ? fmt.pct(c.show_rate) : "-"}</td><td className="r">{fmt.inr(c.cost_per_registration)}</td>
                      <td className="r">{started ? fmt.inr(c.cost_per_verified_visitor) : "-"}</td><td className="r">{fmt.pct(c.opt_out_rate)}</td>
                      <td>{v ? <Verdict v={v.verdict} /> : "-"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button className="ghost small" onClick={() => setDecide({ campaign_id: c.campaign_id, campaign_name: c.campaign_name, decision: v?.verdict && v.verdict !== "insufficient data" ? v.verdict : "keep", rationale: v?.reasons?.join("; ") || "" })}>Decide</button>
                        <button className="ghost small" onClick={() => openTask({ campaign_id: c.campaign_id, owner_name: c.owner_name, title: `Action on ${c.campaign_name}`, rationale: v?.reasons?.join("; ") })}>+Task</button>
                        <button className="ghost small" onClick={() => ask(`Diagnose ${c.campaign_name} as of ${asof}: what is driving its performance and what should we do?`)}>Ask</button>
                      </td>
                    </tr>
                    {open === c.campaign_id && <tr><td colSpan={14}><Drill id={c.campaign_id} asof={asof} />
                      <div className="tiny">Anonymous platform metrics (not people): {fmt.n(c.impressions)} impressions, {fmt.n(c.clicks)} clicks (CTR {fmt.pct(c.ctr, 2)}), {fmt.n(c.landing_page_sessions)} sessions, {fmt.n(c.registration_starts_anon)} form starts.</div></td></tr>}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="note">Visitors and cost per visitor use the registration source campaign (the only attribution the data supports: every person maps to one campaign). Walk-ins ({s.data.totals.walk_in_visitors_unattributed}) are unattributed. Planned budgets are app inputs; the source has only an overall budget.</div>

      {decide && (
        <div className="modal-bg" onClick={() => setDecide(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h2>Log decision: {decide.campaign_name}</h2>
          <div className="stack">
            <label className="f">Decision<select value={decide.decision} onChange={(e) => setDecide({ ...decide, decision: e.target.value })}><option>scale</option><option>keep</option><option>change</option><option>stop</option></select></label>
            <label className="f">Rationale<textarea rows={3} value={decide.rationale} onChange={(e) => setDecide({ ...decide, rationale: e.target.value })} /></label>
            <div className="tiny">Saving also sets the campaign status (scale {"→"} scaling, change {"→"} testing, stop {"→"} stopped, keep {"→"} active).</div>
            <div className="row" style={{ justifyContent: "flex-end" }}><button onClick={() => setDecide(null)}>Cancel</button>
              <button className="primary" onClick={async () => { try { await send("/api/decisions", "POST", { ...decide, evidence: { asof, verdict: verdict(decide.campaign_id) } }); setDecide(null); bump(); toast("Decision logged"); } catch (e: any) { toast(e.message); } }}>Save decision</button></div>
          </div></div></div>
      )}
      {adding && (
        <div className="modal-bg" onClick={() => setAdding(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h2>New campaign</h2>
          <div className="stack">
            {[["campaign_name", "Name"], ["channel", "Channel"], ["owner_name", "Owner"], ["target_audience", "Target audience"], ["objective", "Objective"]].map(([k, l]) => (
              <label className="f" key={k}>{l}<input value={adding[k] || ""} onChange={(e) => setAdding({ ...adding, [k]: e.target.value })} /></label>))}
            <div className="grid g2"><label className="f">Planned budget (INR)<input type="number" value={adding.budget_inr} onChange={(e) => setAdding({ ...adding, budget_inr: Number(e.target.value) })} /></label>
              <label className="f">Status<select value={adding.status} onChange={(e) => setAdding({ ...adding, status: e.target.value })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label></div>
            <div className="tiny">New campaigns show zero results until you add daily marketing rows on the Data page.</div>
            <div className="row" style={{ justifyContent: "flex-end" }}><button onClick={() => setAdding(null)}>Cancel</button>
              <button className="primary" disabled={!adding.campaign_name} onClick={async () => { try { await send("/api/campaigns", "POST", adding); setAdding(null); bump(); toast("Campaign created"); } catch (e: any) { toast(e.message); } }}>Create</button></div>
          </div></div></div>
      )}
    </div>
  );
}
