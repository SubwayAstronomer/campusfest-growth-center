// Deterministic metrics layer. Every number in the dashboard and every number the
// copilot quotes comes from these functions (or the read-only SQL tool), never from the LLM.
// Rules (from the dataset Read me):
//  - a selected date means the end of that day in Asia/Kolkata; nothing later leaks in
//  - latest eligible full-state history version per registration
//  - verified attendance = admitted + verified check-ins of external people, distinct person
//  - targets: latest version effective at or before the snapshot
import { db } from "./db";

export const DEFAULT_ASOF = "2025-04-20";
export const EVENT_START = "2025-04-12";
export const CAMPAIGN_START = "2025-01-20";
export const DEFAULT_SHOW_RATE_ASSUMPTION = 0.72; // pre-event projection only; benchmark: ~28% free-event no-show

export function cut(asof: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asof)) throw new Error(`Invalid date ${asof}; use YYYY-MM-DD`);
  return `${asof}T23:59:59.999+05:30`;
}

const n = (v: any) => (v === null || v === undefined ? 0 : Number(v));
const ratio = (a: number, b: number, d = 4) => (b ? Number((a / b).toFixed(d)) : null);
const money = (a: number, b: number) => (b ? Number((a / b).toFixed(2)) : null);

export async function getEventInfo() {
  const a = await db();
  const [e] = await a.query(`select event_name, to_char(history_start,'YYYY-MM-DD') history_start,
     to_char(history_end,'YYYY-MM-DD') history_end, event_starts_at, event_ends_at from event`);
  return e;
}

export async function getTargets(asof: string) {
  const a = await db();
  const all = await a.query(`select target_version, effective_at, identified_external_people_goal,
      registration_goal, unique_external_visitors_goal, marketing_budget_inr from targets order by effective_at`);
  const c = new Date(cut(asof)).getTime();
  const active = all.filter((t: any) => new Date(t.effective_at).getTime() <= c).pop() || null;
  return { active, history: all };
}

// Per-campaign funnel as of a date.
export async function campaignFunnel(asof: string) {
  const a = await db();
  const ct = cut(asof);
  const rows = await a.query(
    `
    with ext as (select person_id, first_campaign_id, first_seen_at from people where person_type = 'external'),
    st as (
      select distinct on (registration_id) registration_id, status
      from registration_history where effective_at <= $1::timestamptz
      order by registration_id, effective_at desc, history_id desc),
    reg as (
      select r.registration_id, r.person_id, r.campaign_id, coalesce(st.status, 'interested') status
      from registrations r join ext on ext.person_id = r.person_id
      left join st on st.registration_id = r.registration_id
      where r.registered_at <= $1::timestamptz),
    vis as (
      select distinct c.person_id from checkins c join ext on ext.person_id = c.person_id
      where c.occurred_at <= $1::timestamptz and c.result = 'admitted' and c.verification = 'verified'),
    d as (
      select campaign_id, sum(impressions) imp, sum(clicks) clk, sum(landing_page_sessions) sess,
             sum(registration_starts) starts, sum(marketing_spend_inr) spend, sum(reported_reach) reach
      from daily_marketing where activity_date <= $2::date group by campaign_id),
    idn as (select first_campaign_id campaign_id, count(*) n from ext where first_seen_at <= $1::timestamptz group by 1),
    rg as (
      select reg.campaign_id, count(distinct reg.person_id) reg_people,
        count(distinct reg.person_id) filter (where status = 'confirmed') confirmed,
        count(*) filter (where status = 'cancelled') cancelled,
        count(*) filter (where status = 'waitlisted') waitlisted,
        count(*) filter (where status = 'interested') interested,
        count(distinct reg.person_id) filter (where vis.person_id is not null) visitors
      from reg left join vis on vis.person_id = reg.person_id group by reg.campaign_id),
    oo as (
      select i.campaign_id, count(distinct i.person_id) n from interactions i join ext on ext.person_id = i.person_id
      where i.event_type = 'opted_out' and i.occurred_at <= $1::timestamptz group by 1)
    select c.campaign_id, c.campaign_name, c.channel, c.owner_name,
      coalesce(p.status, 'active') plan_status, p.budget_inr, p.target_cost_per_visitor,
      coalesce(d.imp,0) impressions, coalesce(d.clk,0) clicks, coalesce(d.sess,0) landing_page_sessions,
      coalesce(d.starts,0) registration_starts_anon, coalesce(d.reach,0) reported_reach_summed, coalesce(d.spend,0) spend_inr,
      coalesce(idn.n,0) identified_people, coalesce(rg.reg_people,0) registered_people,
      coalesce(rg.confirmed,0) confirmed_people, coalesce(rg.cancelled,0) cancelled,
      coalesce(rg.waitlisted,0) waitlisted, coalesce(rg.interested,0) interested,
      coalesce(rg.visitors,0) verified_visitors, coalesce(oo.n,0) opt_outs
    from campaigns c
    left join campaign_plan p on p.campaign_id = c.campaign_id
    left join d on d.campaign_id = c.campaign_id
    left join idn on idn.campaign_id = c.campaign_id
    left join rg on rg.campaign_id = c.campaign_id
    left join oo on oo.campaign_id = c.campaign_id
    order by c.campaign_id`,
    [ct, asof],
  );
  return rows.map((r: any) => {
    const o: any = {};
    for (const [k, v] of Object.entries(r)) o[k] = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
    for (const k of ["impressions", "clicks", "landing_page_sessions", "registration_starts_anon", "reported_reach_summed",
      "spend_inr", "identified_people", "registered_people", "confirmed_people", "cancelled", "waitlisted",
      "interested", "verified_visitors", "opt_outs"]) o[k] = n(o[k]);
    o.budget_inr = o.budget_inr === null ? null : n(o.budget_inr);
    o.ctr = ratio(o.clicks, o.impressions);
    o.ident_to_reg = ratio(o.registered_people, o.identified_people);
    o.reg_to_confirmed = ratio(o.confirmed_people, o.registered_people);
    o.show_rate = ratio(o.verified_visitors, o.registered_people);
    o.opt_out_rate = ratio(o.opt_outs, o.identified_people);
    o.cost_per_identified = money(o.spend_inr, o.identified_people);
    o.cost_per_registration = money(o.spend_inr, o.registered_people);
    o.cost_per_verified_visitor = money(o.spend_inr, o.verified_visitors);
    o.budget_used = o.budget_inr ? ratio(o.spend_inr, o.budget_inr) : null;
    return o;
  });
}

export async function snapshot(asof: string, showRateAssumption = DEFAULT_SHOW_RATE_ASSUMPTION) {
  const a = await db();
  const ct = cut(asof);
  const camps = await campaignFunnel(asof);
  const [tot] = await a.query(
    `
    with ext as (select person_id from people where person_type = 'external'),
    st as (select distinct on (registration_id) registration_id, status from registration_history
           where effective_at <= $1::timestamptz order by registration_id, effective_at desc, history_id desc),
    reg as (select r.person_id, coalesce(st.status,'interested') status from registrations r
            join ext using (person_id) left join st using (registration_id) where r.registered_at <= $1::timestamptz),
    vis as (select distinct c.person_id from checkins c join ext using (person_id)
            where c.occurred_at <= $1::timestamptz and result = 'admitted' and verification = 'verified')
    select
      (select count(*) from people where person_type = 'external' and first_seen_at <= $1::timestamptz) identified,
      (select count(distinct person_id) from reg) registered,
      (select count(distinct person_id) from reg where status = 'confirmed') confirmed,
      (select count(*) from reg where status = 'cancelled') cancelled,
      (select count(*) from reg where status = 'waitlisted') waitlisted,
      (select count(*) from reg where status = 'interested') interested,
      (select count(*) from vis) visitors,
      (select count(*) from vis where person_id not in (select person_id from reg)) walk_ins,
      (select coalesce(sum(marketing_spend_inr),0) from daily_marketing where activity_date <= $2::date) spend`,
    [ct, asof],
  );
  const t: any = {};
  for (const [k, v] of Object.entries(tot)) t[k] = n(v);
  const { active } = await getTargets(asof);
  const eventStarted = asof >= EVENT_START;
  const elapsed = paceFraction(asof);
  const goals = active ? {
    identified: n(active.identified_external_people_goal), registrations: n(active.registration_goal),
    visitors: n(active.unique_external_visitors_goal), budget: n(active.marketing_budget_inr),
  } : null;
  const projectedVisitors = eventStarted ? t.visitors : Math.round(t.confirmed * showRateAssumption);
  return {
    asof, cutoff: ct, event_started: eventStarted,
    target_version: active?.target_version ?? null, goals,
    totals: {
      identified_external_people: t.identified, registered_external_people: t.registered,
      confirmed: t.confirmed, cancelled: t.cancelled, waitlisted: t.waitlisted, interested: t.interested,
      verified_external_visitors: t.visitors, walk_in_visitors_unattributed: t.walk_ins, spend_inr: t.spend,
      cost_per_verified_visitor: money(t.spend, t.visitors), cost_per_registration: money(t.spend, t.registered),
      show_rate_registered: eventStarted ? ratio(t.visitors - t.walk_ins, t.registered) : null,
    },
    attainment: goals ? {
      identified: ratio(t.identified, goals.identified), registrations: ratio(t.registered, goals.registrations),
      visitors: ratio(t.visitors, goals.visitors), budget_used: ratio(t.spend, goals.budget),
    } : null,
    pacing: goals ? {
      method: "Linear trajectory from campaign start (2025-01-20) to event start (2025-04-12). Assumption, not source data.",
      elapsed_fraction: elapsed,
      identified_vs_pace: elapsed ? ratio(t.identified, goals.identified * elapsed) : null,
      registrations_vs_pace: elapsed ? ratio(t.registered, goals.registrations * elapsed) : null,
      spend_vs_pace: elapsed ? ratio(t.spend, goals.budget * elapsed) : null,
    } : null,
    projection: {
      visitors: projectedVisitors,
      basis: eventStarted ? "Actual verified visitors (event has started)."
        : `Confirmed registrations x assumed show rate ${showRateAssumption} (assumption; actual show rate is unknown before the event).`,
    },
    campaigns: camps,
  };
}

export function paceFraction(asof: string) {
  const s = new Date(`${CAMPAIGN_START}T00:00:00+05:30`).getTime();
  const e = new Date(`${EVENT_START}T00:00:00+05:30`).getTime();
  const c = new Date(cut(asof)).getTime();
  return Math.max(0, Math.min(1, Number(((c - s) / (e - s)).toFixed(4))));
}

// Weekly (or daily) time series per campaign or total.
export async function trend(asof: string, grain: "week" | "day" = "week", campaignId?: string | null) {
  const a = await db();
  const ct = cut(asof);
  const trunc = grain === "day" ? "day" : "week";
  const p: any[] = [ct, asof];
  const cf = campaignId ? `and campaign_id = $3` : "";
  if (campaignId) p.push(campaignId);
  const rows = await a.query(
    `
    with ext as (select person_id, first_campaign_id, first_seen_at from people where person_type='external'),
    sp as (select date_trunc('${trunc}', activity_date::timestamp)::date k, sum(marketing_spend_inr) spend, sum(clicks) clicks,
           sum(landing_page_sessions) sessions from daily_marketing where activity_date <= $2::date ${cf} group by 1),
    idn as (select date_trunc('${trunc}', (first_seen_at at time zone 'Asia/Kolkata'))::date k, count(*) identified from ext
           where first_seen_at <= $1::timestamptz ${campaignId ? "and first_campaign_id = $3" : ""} group by 1),
    rg as (select date_trunc('${trunc}', (registered_at at time zone 'Asia/Kolkata'))::date k, count(*) registrations
           from registrations r join ext using (person_id) where registered_at <= $1::timestamptz ${campaignId ? "and r.campaign_id = $3" : ""} group by 1)
    select to_char(k,'YYYY-MM-DD') period, coalesce(spend,0)::int spend, coalesce(clicks,0)::int clicks,
       coalesce(sessions,0)::int sessions, coalesce(identified,0)::int identified, coalesce(registrations,0)::int registrations
    from sp full join idn using (k) full join rg using (k) order by k`,
    p,
  );
  let cumReg = 0, cumSpend = 0, cumId = 0;
  return rows.map((r: any) => {
    cumReg += n(r.registrations); cumSpend += n(r.spend); cumId += n(r.identified);
    return { ...r, cum_registrations: cumReg, cum_spend: cumSpend, cum_identified: cumId,
      cost_per_registration: money(n(r.spend), n(r.registrations)) };
  });
}

// Funnel leaks: where people drop out, as of a date.
export async function funnelLeaks(asof: string) {
  const a = await db();
  const ct = cut(asof);
  const [r] = await a.query(
    `
    with ext as (select person_id from people where person_type='external'),
    st as (select distinct on (registration_id) registration_id, status, effective_at from registration_history
           where effective_at <= $1::timestamptz order by registration_id, effective_at desc, history_id desc),
    reg as (select r.person_id, r.registered_at, coalesce(st.status,'interested') status, st.effective_at
            from registrations r join ext using (person_id) left join st using (registration_id)
            where r.registered_at <= $1::timestamptz),
    vis as (select distinct c.person_id from checkins c join ext using (person_id)
            where c.occurred_at <= $1::timestamptz and result='admitted' and verification='verified'),
    leads as (select p.person_id from people p where p.person_type='external' and p.first_seen_at <= $1::timestamptz
              and p.first_touch_source='campaign' and p.person_id not in (select person_id from reg)),
    starts as (select distinct i.person_id from interactions i where i.event_type='registration_start'
               and i.occurred_at <= $1::timestamptz)
    select
      (select count(*) from leads) identified_not_registered,
      (select count(*) from leads where person_id in (select person_id from starts)) started_form_not_registered,
      (select count(*) from reg where status='waitlisted') waitlisted_open,
      (select count(*) from reg where status='interested' and registered_at < $1::timestamptz - interval '7 days') stuck_interested_7d,
      (select count(*) from reg where status='cancelled') cancelled,
      (select count(*) from reg where status='confirmed' and person_id not in (select person_id from vis)) confirmed_not_attended,
      (select count(*) from checkins where occurred_at <= $1::timestamptz and result='denied') denied_admissions,
      (select count(*) from checkins where occurred_at <= $1::timestamptz and result='pending') pending_admissions`,
    [ct],
  );
  const o: any = {};
  for (const [k, v] of Object.entries(r)) o[k] = n(v);
  o.event_started = asof >= EVENT_START;
  if (!o.event_started) o.confirmed_not_attended = null;
  o.notes = {
    confirmed_not_attended: "Only meaningful after the event starts (2025-04-12).",
    waitlisted_open: "Registrations whose latest status is waitlisted (never promoted).",
  };
  return o;
}

// Does an engagement signal before the event relate to attendance? Observational, not causal.
export const SIGNALS = ["brochure_download", "event_question_submitted", "nurture_email_sent",
  "nurture_email_opened", "nurture_email_clicked", "opted_out", "page_visit", "registration_start"];

export async function engagementVsAttendance(asof: string, signal: string, campaignId?: string | null) {
  if (!SIGNALS.includes(signal)) throw new Error(`Unknown signal ${signal}. Valid: ${SIGNALS.join(", ")}`);
  if (asof < EVENT_START) return { available: false, reason: "Attendance is unknown before the event starts on 2025-04-12, so this cannot be measured as of this date." };
  const a = await db();
  const ct = cut(asof);
  const p: any[] = [ct, signal];
  if (campaignId) p.push(campaignId);
  const rows = await a.query(
    `
    with ext as (select person_id from people where person_type='external'),
    reg as (select distinct r.person_id from registrations r join ext using (person_id)
            where r.registered_at <= $1::timestamptz ${campaignId ? "and r.campaign_id = $3" : ""}),
    sig as (select distinct person_id from interactions where event_type = $2 and occurred_at <= $1::timestamptz),
    vis as (select distinct c.person_id from checkins c join ext using (person_id)
            where c.occurred_at <= $1::timestamptz and result='admitted' and verification='verified')
    select (sig.person_id is not null) has_signal, count(*)::int registrants,
           count(vis.person_id)::int attended
    from reg left join sig using (person_id) left join vis using (person_id) group by 1 order by 1`,
    p,
  );
  const out: any = { available: true, signal, campaign_id: campaignId || "all",
    caveat: "Observational association among registrants; it does not prove the signal causes attendance." };
  for (const r of rows) {
    const k = r.has_signal ? "with_signal" : "without_signal";
    out[k] = { registrants: n(r.registrants), attended: n(r.attended), show_rate: ratio(n(r.attended), n(r.registrants)) };
  }
  if (out.with_signal && out.without_signal) {
    out.difference_pp = Number(((out.with_signal.show_rate - out.without_signal.show_rate) * 100).toFixed(1));
  }
  return out;
}

// Portfolio-relative scale / change / stop recommendation for each campaign.
export function recommend(c: any, portfolio: { cpv: number | null; cpr: number | null; show: number | null; optout: number | null }, eventStarted: boolean) {
  const reasons: string[] = [];
  const effKey = eventStarted ? "cost_per_verified_visitor" : "cost_per_registration";
  const eff = c[effKey];
  const base = eventStarted ? portfolio.cpv : portfolio.cpr;
  let verdict: "scale" | "keep" | "change" | "stop" = "keep";
  if (eff === null || base === null) return { verdict: "insufficient data", metric: effKey, reasons: ["No spend or no outcomes yet."] };
  const rel = eff / base;
  if (rel >= 2.0) { verdict = "stop"; reasons.push(`${effKey.replace(/_/g, " ")} is ${rel.toFixed(2)}x portfolio (>= 2.0x stop/cap threshold)`); }
  else if (rel >= 1.3) { verdict = "change"; reasons.push(`${effKey.replace(/_/g, " ")} is ${rel.toFixed(2)}x portfolio (>= 1.3x change threshold)`); }
  else if (rel <= 0.8) { verdict = "scale"; reasons.push(`${effKey.replace(/_/g, " ")} is ${rel.toFixed(2)}x portfolio (<= 0.8x scale threshold)`); }
  else reasons.push(`${effKey.replace(/_/g, " ")} is ${rel.toFixed(2)}x portfolio (within keep band 0.8x-1.3x)`);
  if (eventStarted && c.show_rate !== null && portfolio.show && c.show_rate < portfolio.show - 0.1) {
    if (verdict === "scale" || verdict === "keep") verdict = "change";
    reasons.push(`show rate ${(c.show_rate * 100).toFixed(1)}% is >10pp below portfolio ${(portfolio.show * 100).toFixed(1)}%`);
  }
  if (c.opt_out_rate !== null && portfolio.optout && c.opt_out_rate > 2 * portfolio.optout) {
    if (verdict === "scale" || verdict === "keep") verdict = "change";
    reasons.push(`opt-out rate ${(c.opt_out_rate * 100).toFixed(1)}% is >2x portfolio ${(portfolio.optout * 100).toFixed(1)}%`);
  }
  return { verdict, metric: effKey, relative_to_portfolio: Number(rel.toFixed(2)), reasons };
}

export function portfolioOf(camps: any[]) {
  const s = camps.reduce((a, c) => ({
    spend: a.spend + c.spend_inr, vis: a.vis + c.verified_visitors, reg: a.reg + c.registered_people,
    idn: a.idn + c.identified_people, oo: a.oo + c.opt_outs,
  }), { spend: 0, vis: 0, reg: 0, idn: 0, oo: 0 });
  return { cpv: money(s.spend, s.vis), cpr: money(s.spend, s.reg), show: ratio(s.vis, s.reg), optout: ratio(s.oo, s.idn) };
}

export async function diagnose(asof: string) {
  const snap = await snapshot(asof);
  const port = portfolioOf(snap.campaigns);
  const totalSpend = snap.campaigns.reduce((a: number, c: any) => a + c.spend_inr, 0);
  const totalVis = snap.campaigns.reduce((a: number, c: any) => a + c.verified_visitors, 0);
  const totalReg = snap.campaigns.reduce((a: number, c: any) => a + c.registered_people, 0);
  const campaigns = snap.campaigns.map((c: any) => ({
    campaign_id: c.campaign_id, campaign_name: c.campaign_name, owner_name: c.owner_name, plan_status: c.plan_status,
    spend_share: ratio(c.spend_inr, totalSpend),
    outcome_share: snap.event_started ? ratio(c.verified_visitors, totalVis) : ratio(c.registered_people, totalReg),
    outcome_metric: snap.event_started ? "verified visitors" : "registrations",
    ...recommend(c, port, snap.event_started),
  }));
  const leaks = await funnelLeaks(asof);
  return { asof, event_started: snap.event_started, portfolio: port, campaigns, leaks,
    thresholds: { scale: "<= 0.8x portfolio cost", keep: "0.8x-1.3x", change: ">= 1.3x or show rate >10pp below portfolio or opt-out >2x",
      stop: ">= 2.0x portfolio cost" } };
}
