"use client";
import React, { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { useApp, send } from "@/components/ctx";
import { fmt, Loading, Kpi } from "@/components/ui";

const FIELDS: [string, string, number][] = [
  ["budget_inr", "Approved budget (INR)", 1000], ["reserve_inr", "Experiment reserve (INR)", 1000],
  ["spend_elasticity", "Spend elasticity b", 0.05], ["capacity_per_day", "Venue capacity / day", 100],
  ["noshow_reduction", "No-show reduction (Show-Up Engine)", 0.05], ["squad_uplift", "Squad uplift", 0.05],
  ["referral_loop_mult", "Referral loop multiplier", 0.1], ["creator_cpa_inr", "Creator price per verified scan", 10],
  ["lead_recovery_rate", "Warm-lead recovery rate", 0.01], ["waitlist_promote_show", "Promoted-waitlist show rate", 0.05],
];

export default function Plan() {
  const { toast, ask } = useApp();
  const [A, setA] = useState<any>(null);
  const [R, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/plan").then((r) => r.json()).then((j) => { setA(j.assumptions); setR(j.result); }); }, []);
  const run = async (next = A) => { setBusy(true); try { const j = await send("/api/plan", "POST", next); setR(j.result); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  if (!A || !R) return <Loading what="plan model" />;
  const setF = (k: string, v: number) => setA({ ...A, [k]: v });
  const setAlloc = (k: string, v: number) => setA({ ...A, allocation: { ...A.allocation, [k]: v } });
  const steps = R.stretch_case.steps.map((s: any) => ({ bet: s.bet.split(" (")[0], v: s.incremental_visitors }));

  return (
    <div className="stack">
      <div><h1>2026 Plan: Bengaluru</h1><div className="muted small">How high can we aim? Evidence = each channel's 2025 funnel, read live from the data. Everything editable here is an assumption. Change any input and re-run.</div></div>
      <div className="grid g4">
        <Kpi label="2025 actual (verified visitors)" value={fmt.n(R.baseline_2025.visitors)} sub={`spend ${fmt.inr(R.baseline_2025.spend_inr)}`} tag={<span className="tag ev">evidence</span>} />
        <Kpi label="2026 base case" value={fmt.n(R.base_case.total_visitors)} sub={`reallocation + waitlist promotion / ${fmt.inr(R.base_case.cost_per_verified_visitor)} per visitor`} tag={<span className="tag as">model</span>} />
        <Kpi label="2026 stretch case" value={fmt.n(R.stretch_case.total_visitors)} sub={`${fmt.n(R.stretch_case.registrations)} registrations needed`} tag={<span className="tag as">model</span>} />
        <Kpi label="Venue ceiling (unique visitors)" value={fmt.n(R.capacity_unique_max)} sub={R.capacity_binding ? "BINDING: stretch exceeds capacity" : "not binding"} tag={<span className="tag as">assumption</span>} />
      </div>
      {R.budget.over_budget && <div className="alert crit"><span className="icon">!</span><div>Allocation plus reserve ({fmt.inr(R.budget.total)}) exceeds the approved budget ({fmt.inr(R.budget.approved)}).</div></div>}
      {R.missing_baselines?.length > 0 && <div className="alert warn"><span className="icon">!</span><div>No 2025 baseline for: {R.missing_baselines.join(", ")}. These channels are excluded from the model.</div></div>}

      <div className="grid g2">
        <div className="card">
          <h2>Where the stretch comes from (bets in rank order, sequential)</h2>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={steps} layout="vertical" margin={{ left: 10, right: 30 }}>
              <CartesianGrid stroke="#e7e7e7" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} stroke="#c2c2c2" />
              <YAxis type="category" dataKey="bet" width={170} tick={{ fontSize: 11, fill: "#444" }} stroke="#c2c2c2" />
              <Tooltip formatter={(v: any) => `+${v} visitors`} />
              <Bar dataKey="v" name="Incremental visitors" radius={[0, 4, 4, 0]} label={{ position: "right", fontSize: 11, fill: "#191919" }}>
                {steps.map((_: any, i: number) => <Cell key={i} fill="#257de0" />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="tiny">Base {fmt.n(R.base_case.total_visitors)} + bets = stretch {fmt.n(R.stretch_case.total_visitors)}. Increments are computed in sequence so overlapping bets are not double counted.</div>
        </div>
        <div className="card">
          <h2>Sensitivity to the one assumption the data cannot pin down</h2>
          <table className="t"><thead><tr><th>Spend elasticity b</th><th className="r">Base</th><th className="r">Stretch</th><th>Meaning</th></tr></thead>
            <tbody>{R.sensitivity.map((x: any) => (
              <tr key={x.spend_elasticity} style={x.spend_elasticity === A.spend_elasticity ? { background: "#f6faff" } : {}}><td>{x.spend_elasticity}</td>
                <td className="r">{fmt.n(x.base)}</td><td className="r">{fmt.n(x.stretch)}</td>
                <td className="small muted">{x.spend_elasticity <= 0.5 ? "harsh diminishing returns" : x.spend_elasticity >= 1 ? "no diminishing returns (optimistic)" : "moderate"}</td></tr>))}</tbody></table>
          <div className="tiny" style={{ marginTop: 6 }}>Even with harsh diminishing returns, the base case beats the 2025 revised goal of 2,200.</div>
          <button className="ghost small" onClick={() => ask("Explain the 2026 base and stretch targets: which numbers are evidence and which are assumptions, and what is the biggest risk?")}>Ask AI to explain the target</button>
        </div>
      </div>

      <div className="stack">
        <div className="card">
          <div className="between"><h2>Channel allocation</h2><span className="small muted">allocated {fmt.inr(R.budget.allocated)} + reserve {fmt.inr(R.budget.reserve)}</span></div>
          <table className="t compact"><thead><tr><th>Channel</th><th className="r">2025 spend</th><th className="r">2025 visitors</th><th className="r">2026 spend</th><th className="r">Base visitors</th><th className="r">Cost / visitor</th></tr></thead>
            <tbody>{R.channels.map((c: any) => (
              <tr key={c.channel}><td>{c.channel}</td><td className="r">{fmt.inr(c.evidence_2025.spend)}</td><td className="r">{fmt.n(c.evidence_2025.visitors)}</td>
                <td className="r"><input type="number" step={1000} style={{ width: 90, textAlign: "right" }} value={A.allocation[c.channel]} onChange={(e) => setAlloc(c.channel, Number(e.target.value))} /></td>
                <td className="r">{fmt.n(c.visitors)}</td><td className="r">{fmt.inr(c.cpv)}</td></tr>))}</tbody></table>
        </div>
        <div className="card">
          <h2>Assumptions</h2>
          <div className="grid g2">
            {FIELDS.map(([k, l, step]) => (
              <label className="f" key={k} title={R.assumption_notes?.[k] || ""}>{l}
                <input type="number" step={step} value={A[k]} onChange={(e) => setF(k, Number(e.target.value))} />
                <span className="tiny">{R.assumption_notes?.[k]?.slice(0, 110)}</span></label>
            ))}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" onClick={() => run()} disabled={busy}>{busy ? "Running..." : "Re-run model"}</button>
            <button onClick={() => fetch("/api/plan").then((r) => r.json()).then((j) => { setA(j.assumptions); setR(j.result); })}>Reset to defaults</button>
          </div>
        </div>
      </div>
    </div>
  );
}
