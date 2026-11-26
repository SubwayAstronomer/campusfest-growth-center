"use client";
import React from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { useApp, useApi } from "@/components/ctx";
import { Kpi, fmt, Loading, ErrorBox, Verdict } from "@/components/ui";

const START = new Date("2025-01-20T00:00:00+05:30").getTime();
const END = new Date("2025-04-12T00:00:00+05:30").getTime();

export default function Overview() {
  const { asof, openTask, ask } = useApp();
  const s = useApi<any>(`/api/snapshot?asof=${asof}`);
  const d = useApi<any>(`/api/diagnose?asof=${asof}`);
  const t = useApi<any[]>(`/api/trend?asof=${asof}&grain=week`);
  if (s.error) return <ErrorBox e={s.error} />;
  if (!s.data) return <Loading what="snapshot" />;
  const S = s.data, T = S.totals, G = S.goals || {}, P = S.pacing || {};
  const started = S.event_started;

  const regGoal = G.registrations || 0;
  const series = (t.data || []).map((r: any) => {
    const ts = new Date(`${r.period}T00:00:00+05:30`).getTime() + 7 * 864e5;
    const frac = Math.max(0, Math.min(1, (ts - START) / (END - START)));
    return { ...r, week: r.period.slice(5), target_pace: Math.round(regGoal * frac) };
  });

  const alerts: { level: string; text: string; task?: any; q: string }[] = [];
  if (!started && P.registrations_vs_pace !== null && P.registrations_vs_pace < 0.85)
    alerts.push({ level: "crit", text: `Registrations are at ${fmt.pct(P.registrations_vs_pace, 0)} of the linear pace to the ${fmt.n(regGoal)} goal (${S.target_version}).`,
      task: { title: "Close registration pacing gap", priority: "high", rationale: `Registrations ${T.registered_external_people} vs pace ${Math.round(regGoal * P.elapsed_fraction)} as of ${asof}.` },
      q: `As of ${asof}, how far behind the registration goal are we and which campaigns can close the gap fastest?` });
  if (started && G.visitors && T.verified_external_visitors < G.visitors)
    alerts.push({ level: "crit", text: `Verified visitors ${fmt.n(T.verified_external_visitors)} vs goal ${fmt.n(G.visitors)} (${fmt.pct(S.attainment.visitors, 0)}).`,
      q: "Why did we miss the visitor goal, and what would have closed the gap?" });
  for (const c of d.data?.campaigns || []) if (c.verdict === "stop" || c.verdict === "change")
    alerts.push({ level: c.verdict === "stop" ? "crit" : "warn", text: `${c.campaign_name}: ${c.verdict.toUpperCase()}. ${c.reasons.join("; ")}.`,
      task: { title: `${c.verdict === "stop" ? "Cap / stop" : "Fix"} ${c.campaign_name}`, campaign_id: c.campaign_id, owner_name: c.owner_name, priority: c.verdict === "stop" ? "high" : "medium", rationale: c.reasons.join("; ") + ` (as of ${asof})` },
      q: `Explain the ${c.verdict} call for ${c.campaign_name} as of ${asof} and what we should do instead.` });
  const L = d.data?.leaks;
  if (L?.waitlisted_open) alerts.push({ level: "warn", text: `${L.waitlisted_open} waitlisted registrations were never promoted.`,
    task: { title: "Auto-promote waitlist when confirmed registrants cancel", priority: "high", rationale: `${L.waitlisted_open} waitlisted, ${L.cancelled} cancelled as of ${asof}.` }, q: "How many people are stuck on the waitlist and what is it costing us?" });
  if (L?.started_form_not_registered) alerts.push({ level: "warn", text: `${L.started_form_not_registered} identified leads started the registration form but never finished.`,
    task: { title: "Form-abandon nudge within 1 hour", priority: "medium", rationale: `${L.started_form_not_registered} abandoned forms as of ${asof}.` }, q: "Which campaigns produce the most abandoned registration forms?" });
  if (L?.stuck_interested_7d) alerts.push({ level: "info", text: `${L.stuck_interested_7d} registrations still "interested" after 7+ days (never confirmed).`,
    q: "How many registrations are stuck in interested and from which campaigns?" });

  return (
    <div className="stack">
      <div className="between">
        <div><h1>Overview</h1><div className="muted small">As of end of {asof} IST / targets: <b>{S.target_version || "none yet"}</b> / {started ? "event has started: actual attendance shown" : "pre-event: attendance not yet observable"}</div></div>
      </div>
      <div className="grid g5">
        <Kpi label="Identified external people" value={fmt.n(T.identified_external_people)} sub={`goal ${fmt.n(G.identified)} / pace ${fmt.pct(P.identified_vs_pace, 0)}`} progress={S.attainment?.identified} />
        <Kpi label="Registered people" value={fmt.n(T.registered_external_people)} sub={`goal ${fmt.n(G.registrations)} / pace ${fmt.pct(P.registrations_vs_pace, 0)}`} progress={S.attainment?.registrations} />
        <Kpi label={started ? "Verified visitors" : "Projected visitors"} value={fmt.n(started ? T.verified_external_visitors : S.projection.visitors)}
          tag={<span className={`tag ${started ? "ev" : "as"}`}>{started ? "evidence" : "assumption"}</span>}
          sub={started ? `goal ${fmt.n(G.visitors)} / incl. ${T.walk_in_visitors_unattributed} walk-ins` : `goal ${fmt.n(G.visitors)} / confirmed x 0.72`} progress={started ? S.attainment?.visitors : (G.visitors ? S.projection.visitors / G.visitors : null)} />
        <Kpi label="Net marketing spend" value={fmt.inr(T.spend_inr)} sub={`budget ${fmt.inr(G.budget)} / pace ${fmt.pct(P.spend_vs_pace, 0)}`} progress={S.attainment?.budget_used} />
        <Kpi label={started ? "Cost per verified visitor" : "Cost per registration"} value={fmt.inr(started ? T.cost_per_verified_visitor : T.cost_per_registration)}
          sub={started ? `show rate of registrants ${fmt.pct(T.show_rate_registered)}` : "visitor cost unknown until event"} />
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Funnel (identified people, not anonymous clicks)</h2>
          {[
            ["Identified", T.identified_external_people],
            ["Registered", T.registered_external_people],
            ["Confirmed", T.confirmed],
            ["Verified (registered)", started ? T.verified_external_visitors - T.walk_in_visitors_unattributed : null],
          ].map(([k, v]: any, i, arr) => {
            const prev = i ? arr[i - 1][1] : null;
            return (
              <div className="funnel-row" key={k}>
                <span className="small">{k}</span>
                <div><div className="fb" style={{ width: v === null ? 0 : `${(v / T.identified_external_people) * 100}%` }} /></div>
                <span className="num r">{v === null ? "unknown yet" : fmt.n(v)}</span>
                <span className="tiny num">{v !== null && prev ? fmt.pct(v / prev, 0) : ""}</span>
              </div>
            );
          })}
          <div className="tiny" style={{ marginTop: 8 }}>
            Also: {fmt.n(T.cancelled)} cancelled, {fmt.n(T.waitlisted)} waitlisted, {fmt.n(T.interested)} unconfirmed; {fmt.n(T.walk_in_visitors_unattributed)} walk-in visitors (no registration, unattributed).
          </div>
        </div>
        <div className="card">
          <div className="between"><h2>Cumulative registrations vs target pace</h2><span className="tag as">pace line = linear assumption</span></div>
          {!t.data ? <Loading /> : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={series} margin={{ left: 0, right: 10, top: 6 }}>
                <CartesianGrid stroke="#e7e7e7" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#666" }} stroke="#c2c2c2" />
                <YAxis tick={{ fontSize: 11, fill: "#666" }} stroke="#c2c2c2" width={44} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="cum_registrations" name="Registrations (actual)" stroke="#257de0" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="target_pace" name={`Pace to ${fmt.n(regGoal)} goal`} stroke="#8a8a8a" strokeDasharray="4 4" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>What needs attention</h2>
          {!d.data ? <Loading what="diagnosis" /> : alerts.length === 0 ? <div className="muted small">No rule breaches as of this date.</div> : alerts.map((a, i) => (
            <div className={`alert ${a.level}`} key={i}>
              <span className="icon">{a.level === "crit" ? "!" : a.level === "warn" ? "▲" : "i"}</span>
              <div style={{ flex: 1 }}>
                <div className="small">{a.text}</div>
                <div className="row" style={{ marginTop: 4 }}>
                  {a.task && <button className="ghost small" onClick={() => openTask(a.task)}>+ Create task</button>}
                  <button className="ghost small" onClick={() => ask(a.q)}>Ask AI why</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Weekly cost per registration</h2>
          {!t.data ? <Loading /> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={series} margin={{ left: 0, right: 10, top: 6 }}>
                <CartesianGrid stroke="#e7e7e7" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#666" }} stroke="#c2c2c2" />
                <YAxis tick={{ fontSize: 11, fill: "#666" }} stroke="#c2c2c2" width={44} />
                <Tooltip formatter={(v: any) => fmt.inr(v)} />
                <Bar dataKey="cost_per_registration" name="Cost per registration" fill="#257de0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="tiny">Spend is net posted ledger by activity date; credits after the event can make late weeks negative.</div>
        </div>
      </div>

      <div className="card">
        <h2>Campaign calls (portfolio-relative thresholds)</h2>
        {!d.data ? <Loading /> : (
          <table className="t"><thead><tr><th>Campaign</th><th>Owner</th><th className="r">Spend share</th><th className="r">{d.data.campaigns[0]?.outcome_metric} share</th><th className="r">Cost vs portfolio</th><th>Call</th><th>Why</th></tr></thead>
            <tbody>{d.data.campaigns.map((c: any) => (
              <tr key={c.campaign_id}><td>{c.campaign_name}</td><td className="small">{c.owner_name}</td><td className="r">{fmt.pct(c.spend_share)}</td><td className="r">{fmt.pct(c.outcome_share)}</td>
                <td className="r">{fmt.x(c.relative_to_portfolio)}</td><td><Verdict v={c.verdict} /></td><td className="small muted">{c.reasons?.join("; ")}</td></tr>
            ))}</tbody></table>
        )}
        <div className="tiny" style={{ marginTop: 6 }}>Rules: scale {"<="} 0.8x portfolio cost; keep 0.8-1.3x; change {">="} 1.3x, show rate {">"}10pp below portfolio, or opt-outs {">"}2x; stop/cap {">="} 2.0x. Cost = per verified visitor after the event starts, per registration before.</div>
      </div>
    </div>
  );
}
