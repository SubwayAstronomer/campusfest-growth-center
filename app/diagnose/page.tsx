"use client";
import React from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useApp, useApi } from "@/components/ctx";
import { fmt, Loading, ErrorBox, Verdict } from "@/components/ui";

const SIGNAL_LABEL: Record<string, string> = {
  brochure_download: "Downloaded brochure", event_question_submitted: "Asked a question", nurture_email_sent: "Got nurture email",
  nurture_email_opened: "Opened nurture email", nurture_email_clicked: "Clicked nurture email", opted_out: "Opted out of messages",
  registration_start: "Identified form start",
};

export default function Diagnose() {
  const { asof, ask, openTask } = useApp();
  const s = useApi<any>(`/api/snapshot?asof=${asof}`);
  const d = useApi<any>(`/api/diagnose?asof=${asof}`);
  const e = useApi<any>(`/api/engagement?asof=${asof}`);
  if (s.error || d.error) return <ErrorBox e={s.error || d.error} />;
  if (!s.data || !d.data) return <Loading what="diagnosis" />;
  const started = s.data.event_started;
  const SHORT: Record<string, string> = { C01: "Ambassadors", C02: "Paid social", C03: "Creators", C04: "Colleges", C05: "Referrals", C06: "Organic", C07: "Community" };
  const share = d.data.campaigns.map((c: any) => ({ name: SHORT[c.campaign_id] || c.campaign_name, spend: Number(((c.spend_share || 0) * 100).toFixed(1)), outcome: Number(((c.outcome_share || 0) * 100).toFixed(1)) }));
  const L = d.data.leaks;
  const camps = s.data.campaigns;
  const worst = (k: string, dir: 1 | -1) => { const vals = camps.map((c: any) => c[k]).filter((v: any) => v !== null); return dir === 1 ? Math.max(...vals) : Math.min(...vals); };

  return (
    <div className="stack">
      <div><h1>Diagnose</h1><div className="muted small">Where performance comes from and where it leaks, as of {asof}. All relationships here are observational: there were no holdouts in the source data.</div></div>
      <div className="grid g2">
        <div className="card">
          <h2>Spend share vs {started ? "verified-visitor" : "registration"} share</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={share} margin={{ left: 0, right: 8, top: 6 }} barGap={2}>
              <CartesianGrid stroke="#e7e7e7" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: "#666" }} stroke="#c2c2c2" interval={0} height={44} />
              <YAxis tick={{ fontSize: 11, fill: "#666" }} stroke="#c2c2c2" width={34} unit="%" />
              <Tooltip formatter={(v: any) => `${v}%`} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="spend" name="Share of spend" fill="#257de0" radius={[4, 4, 0, 0]} />
              <Bar dataKey="outcome" name={`Share of ${started ? "verified visitors" : "registrations"}`} fill="#f47230" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="tiny">A blue bar taller than its orange bar means the campaign buys less than its share of outcomes.</div>
        </div>
        <div className="card">
          <h2>Funnel leaks</h2>
          {[
            ["Identified leads never registered", L.identified_not_registered, "Retarget warm leads only; cheapest incremental pool."],
            ["...of which started the form but did not finish", L.started_form_not_registered, "Form-abandon nudge within 1 hour."],
            ["Waitlisted, never promoted", L.waitlisted_open, "Auto-promote when a confirmed registrant cancels."],
            ["Registered 7+ days, still unconfirmed", L.stuck_interested_7d, "Confirmation reminder at day 2 and day 6."],
            ["Cancelled registrations", L.cancelled, "Win-back: 16% of cancellers reconfirmed in 2025."],
            ["Confirmed but did not attend", L.confirmed_not_attended, started ? "Show-Up Engine: reminders + refundable credit." : "Observable only after the event starts."],
            ["Denied / pending admissions", `${L.denied_admissions} / ${L.pending_admissions}`, "Gate ops: not counted as attendance."],
          ].map(([k, v, a]: any) => (
            <div className="between" key={k} style={{ padding: "6px 0", borderBottom: "1px solid #f1f1f1" }}>
              <div><div className="small">{k}</div><div className="tiny">{a}</div></div>
              <div className="row"><b className="num">{v === null ? "n/a" : typeof v === "number" ? fmt.n(v) : v}</b>
                {typeof v === "number" && v > 0 && <button className="ghost small" onClick={() => openTask({ title: a.split(":")[0].replace(/\.$/, ""), rationale: `${k}: ${v} as of ${asof}`, priority: "medium" })}>+Task</button>}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Stage conversion by campaign</h2>
        <table className="t"><thead><tr><th>Campaign</th><th className="r">Identified {"→"} registered</th><th className="r">Registered {"→"} confirmed</th>
          <th className="r">Registered {"→"} attended</th><th className="r">Opt-out rate</th><th className="r">Cancelled</th><th>Call</th><th></th></tr></thead>
          <tbody>{camps.map((c: any) => {
            const v = d.data.campaigns.find((x: any) => x.campaign_id === c.campaign_id);
            const bad = (k: string, dir: 1 | -1) => (c[k] !== null && c[k] === worst(k, dir) ? { color: "var(--crit-ink)", fontWeight: 600 } : {});
            return (<tr key={c.campaign_id}><td>{c.campaign_name}</td>
              <td className="r" style={bad("ident_to_reg", -1)}>{fmt.pct(c.ident_to_reg)}</td>
              <td className="r" style={bad("reg_to_confirmed", -1)}>{fmt.pct(c.reg_to_confirmed)}</td>
              <td className="r" style={started ? bad("show_rate", -1) : {}}>{started ? fmt.pct(c.show_rate) : "after event"}</td>
              <td className="r" style={bad("opt_out_rate", 1)}>{fmt.pct(c.opt_out_rate)}</td><td className="r">{fmt.n(c.cancelled)}</td>
              <td><Verdict v={v?.verdict || "keep"} /></td>
              <td><button className="ghost small" onClick={() => ask(`Where is the bottleneck for ${c.campaign_name} as of ${asof}?`)}>Ask</button></td></tr>);
          })}</tbody></table>
        <div className="tiny" style={{ marginTop: 6 }}>Worst value in each column is highlighted in red (and bold for readers who cannot see the color).</div>
      </div>

      <div className="card">
        <div className="between"><h2>Which pre-event signals go with attendance?</h2><span className="tag ev">evidence, observational</span></div>
        {!started ? <div className="note">Attendance is unknown before 12 April 2025, so this analysis is not available for {asof}. Move the date to Day 1 close or later.</div>
          : !e.data ? <Loading /> : (
            <table className="t"><thead><tr><th>Signal among registrants</th><th className="r">Registrants with</th><th className="r">Show rate with</th><th className="r">Show rate without</th><th className="r">Difference</th><th>Read</th></tr></thead>
              <tbody>{Object.entries<any>(e.data).map(([k, r]) => r.available === false || !r.with_signal || !r.without_signal ? null : (
                <tr key={k}><td>{SIGNAL_LABEL[k] || k}</td><td className="r">{fmt.n(r.with_signal.registrants)}</td><td className="r">{fmt.pct(r.with_signal.show_rate)}</td>
                  <td className="r">{fmt.pct(r.without_signal?.show_rate)}</td><td className="r"><b>{r.difference_pp > 0 ? "+" : ""}{r.difference_pp} pp</b></td>
                  <td className="small muted">{Math.abs(r.difference_pp) < 2 ? "No meaningful difference" : r.difference_pp > 0 ? "Intent signal: use in show-up score" : "Risk signal"}</td></tr>
              ))}</tbody></table>
          )}
        <div className="tiny" style={{ marginTop: 6 }}>Nurture email shows almost no difference in attendance: with no holdout we cannot claim it caused anything, and the data gives no reason to scale it.</div>
      </div>
    </div>
  );
}
