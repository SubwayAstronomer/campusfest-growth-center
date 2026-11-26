// CampusFest 2026 (Bengaluru) target model. Mirrors scripts/model.py.
// Evidence: each channel's 2025 funnel, read live from the database (so edited data flows through).
// Everything in DEFAULT_ASSUMPTIONS is an assumption and is labelled as such in the UI and README.
import { snapshot } from "./metrics";

export const DEFAULT_ASSUMPTIONS = {
  budget_inr: 300000,
  reserve_inr: 25000,
  spend_elasticity: 0.7,
  capacity_per_day: 3000,
  waitlist_promote_show: 0.7,
  noshow_reduction: 0.3,
  squad_uplift: 0.25,
  referral_loop_mult: 1.5,
  creator_cpa_inr: 150,
  lead_recovery_leads: 700,
  lead_recovery_rate: 0.15,
  allocation: {
    "College Partnerships": 70000, "Student Referrals": 50000, "Campus Ambassadors": 55000,
    "Community Groups": 25000, "Organic Search": 20000, "Creator Partners": 25000, "Paid Social": 30000,
  } as Record<string, number>,
};
export type Assumptions = typeof DEFAULT_ASSUMPTIONS;

export const ASSUMPTION_NOTES: Record<string, string> = {
  budget_inr: "Same as 2025 revised approved budget (source: Targets sheet).",
  reserve_inr: "Held back for experiments and Show-Up Engine operations.",
  spend_elasticity: "Doubling a channel's spend gives 2^b times the output. 2025 data cannot identify b (spend moved in 2-3 steps, confounded with time), so b is an assumption; see sensitivity.",
  capacity_per_day: "Venue safe unique-visitor capacity per day. Not in source data; confirm with venue.",
  waitlist_promote_show: "Show rate for waitlisted people if promoted; 2025 registrant average was 0.69.",
  noshow_reduction: "Relative cut in no-show from reminders + refundable show-up credit. Benchmark: free ~28% vs paid ~17% median no-show (PheedLoop), a ~39% relative gap.",
  squad_uplift: "Extra registrations on College Partnerships and Ambassadors from group (squad) passes.",
  referral_loop_mult: "Referral output multiplier from give-get rewards and Day-2 bring-a-friend pass.",
  creator_cpa_inr: "Price paid to creators per admitted+verified check-in from their QR code.",
  lead_recovery_leads: "Identified-but-unregistered leads; 2025 had 700 (evidence).",
  lead_recovery_rate: "Share of those leads recovered by retargeting and form-abandon nudges.",
};

export async function baselines(asof = "2025-04-20") {
  const s = await snapshot(asof);
  return {
    asof, walk_ins: s.totals.walk_in_visitors_unattributed, waitlisted: s.totals.waitlisted,
    total_visitors: s.totals.verified_external_visitors, total_spend: s.totals.spend_inr,
    visits_per_visitor: await visitsPerVisitor(asof),
    channels: Object.fromEntries(s.campaigns.map((c: any) => [c.campaign_name, {
      spend: c.spend_inr, registrations: c.registered_people, visitors: c.verified_visitors, show_rate: c.show_rate,
    }])),
  };
}

async function visitsPerVisitor(asof: string) {
  const { db } = await import("./db");
  const a = await db();
  const [r] = await a.query(`
    with v as (select person_id, (occurred_at at time zone 'Asia/Kolkata')::date d from checkins c
      join people p using (person_id) where p.person_type='external' and result='admitted' and verification='verified'
      and occurred_at <= $1::timestamptz)
    select count(distinct (person_id, d))::float / nullif(count(distinct person_id),0) r from v`, [`${asof}T23:59:59+05:30`]);
  return r?.r ? Number(Number(r.r).toFixed(3)) : 1.357;
}

export function runModel(base: Awaited<ReturnType<typeof baselines>>, A: Assumptions) {
  const b = A.spend_elasticity;
  const rows: any[] = [];
  const missing: string[] = [];
  for (const [name, spend] of Object.entries(A.allocation)) {
    const c = base.channels[name];
    if (!c || !c.spend || !c.registrations) { missing.push(name); continue; }
    const k = Math.pow(spend / c.spend, b);
    rows.push({ channel: name, spend, registrations: c.registrations * k, visitors: c.visitors * k,
      show_rate: c.show_rate ?? 0, cpv: c.visitors * k ? spend / (c.visitors * k) : null,
      evidence_2025: { spend: c.spend, registrations: c.registrations, visitors: c.visitors } });
  }
  const chVis = rows.reduce((a, r) => a + r.visitors, 0);
  const waitlist = base.waitlisted * A.waitlist_promote_show;
  const baseTotal = chVis + waitlist + base.walk_ins;

  // Stretch: apply bets in rank order; contributions are sequential (no double counting).
  const cur = rows.map((r) => ({ ...r }));
  const tot = () => cur.reduce((a, r) => a + r.visitors, 0);
  const steps: { bet: string; incremental_visitors: number }[] = [];
  let t0 = tot();
  for (const r of cur) if (["College Partnerships", "Campus Ambassadors"].includes(r.channel)) {
    r.registrations *= 1 + A.squad_uplift; r.visitors = r.registrations * r.show_rate;
  }
  steps.push({ bet: "Squad passes via college clubs + ambassadors", incremental_visitors: tot() - t0 });
  t0 = tot();
  for (const r of cur) if (r.channel === "Student Referrals") { r.registrations *= A.referral_loop_mult; r.visitors = r.registrations * r.show_rate; }
  steps.push({ bet: "Referral loop 2.0 (give-get + Day-2 friend pass)", incremental_visitors: tot() - t0 });
  t0 = tot();
  for (const r of cur) if (r.channel === "Creator Partners") {
    r.visitors = (A.allocation["Creator Partners"] || 0) / A.creator_cpa_inr; r.registrations = r.visitors / Math.max(r.show_rate, 0.01);
  }
  steps.push({ bet: "Creators paid per verified scan", incremental_visitors: tot() - t0 });
  const recReg = A.lead_recovery_leads * A.lead_recovery_rate;
  const avgShow = tot() / cur.reduce((a, r) => a + r.registrations, 0);
  const recVis = recReg * avgShow;
  steps.push({ bet: "Warm-lead recovery (retargeting + form-abandon nudges)", incremental_visitors: recVis });
  t0 = tot() + recVis;
  let newVis = 0;
  for (const r of cur) newVis += r.registrations * (1 - (1 - r.show_rate) * (1 - A.noshow_reduction));
  newVis += recReg * (1 - (1 - avgShow) * (1 - A.noshow_reduction));
  steps.push({ bet: "Show-Up Engine (intent-scored reminders + refundable show-up credit)", incremental_visitors: newVis - t0 });
  const stretchTotal = newVis + waitlist + base.walk_ins;
  const capacity = (A.capacity_per_day * 2) / base.visits_per_visitor;
  const spent = Object.values(A.allocation).reduce((a, v) => a + v, 0);
  return {
    base_case: { total_visitors: Math.round(baseTotal), channel_visitors: Math.round(chVis),
      waitlist_promotion: Math.round(waitlist), walk_ins: base.walk_ins,
      cost_per_verified_visitor: Math.round(spent / baseTotal) },
    stretch_case: { total_visitors: Math.round(stretchTotal), capped_by_capacity: Math.round(Math.min(stretchTotal, capacity)),
      registrations: Math.round(cur.reduce((a, r) => a + r.registrations, 0) + recReg),
      steps: steps.map((s) => ({ ...s, incremental_visitors: Math.round(s.incremental_visitors) })) },
    capacity_unique_max: Math.round(capacity),
    capacity_binding: stretchTotal > capacity,
    budget: { allocated: spent, reserve: A.reserve_inr, total: spent + A.reserve_inr, approved: A.budget_inr,
      over_budget: spent + A.reserve_inr > A.budget_inr },
    channels: rows.map((r) => ({ ...r, registrations: Math.round(r.registrations), visitors: Math.round(r.visitors),
      cpv: r.cpv ? Math.round(r.cpv) : null })),
    missing_baselines: missing,
  };
}

export async function planWithSensitivity(A: Assumptions) {
  const base = await baselines();
  const main = runModel(base, A);
  const sensitivity = [0.5, 0.6, 0.7, 0.85, 1.0].map((b) => {
    const r = runModel(base, { ...A, spend_elasticity: b });
    return { spend_elasticity: b, base: r.base_case.total_visitors, stretch: r.stretch_case.total_visitors };
  });
  return { ...main, sensitivity, baseline_2025: { visitors: base.total_visitors, spend_inr: base.total_spend, note: "Recomputed live from current data." },
    live_2025: base, assumption_notes: ASSUMPTION_NOTES };
}
