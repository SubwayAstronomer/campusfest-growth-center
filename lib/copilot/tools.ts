// Copilot tool layer. The LLM chooses tools; these functions compute every number.
import { db } from "../db";
import { snapshot, campaignFunnel, diagnose, trend, engagementVsAttendance, SIGNALS, getTargets, getEventInfo } from "../metrics";
import { planWithSensitivity, DEFAULT_ASSUMPTIONS, ASSUMPTION_NOTES } from "../plan";
import { listTasks, listCampaigns } from "../ops";

const DATE = { type: "STRING", description: "Snapshot date YYYY-MM-DD (end of day IST). Defaults to the dashboard date." };
const CAMP = { type: "STRING", description: "Campaign id (C01..) or name, optional." };

export const TOOL_DECLARATIONS = [
  { name: "get_overview", description: "Headline KPIs as of a date: identified people, registrations, statuses, verified visitors, walk-ins, spend, active targets, attainment, linear pacing vs target, and projected visitors (pre-event projections use an assumed show rate).",
    parameters: { type: "OBJECT", properties: { as_of: DATE } } },
  { name: "get_campaign_metrics", description: "Per-campaign funnel as of a date: spend, impressions, clicks, sessions, identified people, registrations, confirmed, cancelled, waitlisted, verified visitors, opt-outs, conversion rates, cost per registration, cost per verified visitor, show rate, plan status and planned budget.",
    parameters: { type: "OBJECT", properties: { as_of: DATE, campaign: CAMP } } },
  { name: "diagnose_campaigns", description: "Scale/keep/change/stop verdict per campaign using fixed portfolio-relative thresholds, spend share vs outcome share, and funnel leaks (unregistered leads, abandoned forms, waitlist never promoted, stuck interested, cancellations, confirmed no-shows, denied/pending admissions).",
    parameters: { type: "OBJECT", properties: { as_of: DATE } } },
  { name: "get_trend", description: "Time series (week or day) of spend, clicks, sessions, identified people, registrations, cumulative values and cost per registration, for all campaigns or one.",
    parameters: { type: "OBJECT", properties: { as_of: DATE, grain: { type: "STRING", enum: ["week", "day"] }, campaign: CAMP } } },
  { name: "engagement_vs_attendance", description: `Show rate of registrants with vs without an engagement signal (observational). Signals: ${SIGNALS.join(", ")}. Only available on or after 2025-04-12.`,
    parameters: { type: "OBJECT", properties: { as_of: DATE, signal: { type: "STRING", enum: SIGNALS }, campaign: CAMP }, required: ["signal"] } },
  { name: "get_plan_model", description: "2026 Bengaluru target model: base case, stretch case, bet-by-bet incremental visitors, capacity check, budget check and sensitivity. Optional overrides of assumptions (e.g. {\"spend_elasticity\":0.5} or {\"allocation\":{\"Paid Social\":60000}}).",
    parameters: { type: "OBJECT", properties: { overrides_json: { type: "STRING", description: "JSON object of assumption overrides, optional." } } } },
  { name: "list_tasks", description: "Execution tasks with owner, due date, status, priority, linked campaign and rationale.",
    parameters: { type: "OBJECT", properties: { status: { type: "STRING", enum: ["todo", "doing", "blocked", "done"] }, campaign: CAMP, owner: { type: "STRING" } } } },
  { name: "list_campaign_settings", description: "Campaign master data and management settings: channel, owner, audience, objective, planned dates, plan status, planned budget, notes.",
    parameters: { type: "OBJECT", properties: {} } },
  { name: "get_data_coverage", description: "What the data does and does not contain: tables, date ranges, definitions, and known gaps. Call this before saying something cannot be answered, or when unsure.",
    parameters: { type: "OBJECT", properties: {} } },
  { name: "query_data", description: `Read-only SQL (Postgres SELECT only, max 200 rows) for questions the other tools do not cover. Tables:
event(event_name, history_start, history_end, event_starts_at, event_ends_at)
targets(target_version, effective_at, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr)
campaigns(campaign_id, campaign_name, channel, target_audience, objective, owner_name, planned_start_at, planned_end_at)
daily_marketing(activity_id, campaign_id, activity_date, impressions, clicks, reported_reach, landing_page_sessions, registration_starts, marketing_spend_inr, platform)  -- anonymous event counts, not people
people(person_id, person_name, person_type[external|internal|staff|test], first_seen_at, first_touch_source[campaign|walk_in|internal_registration|event_access], first_campaign_id)
interactions(interaction_id, person_id, campaign_id, occurred_at, event_type[page_visit|brochure_download|registration_start|event_question_submitted|nurture_email_sent|nurture_email_opened|nurture_email_clicked|opted_out], detail)
registrations(registration_id, person_id, campaign_id, registered_at)
registration_history(history_id, registration_id, person_id, campaign_id, effective_at, status[interested|confirmed|cancelled|waitlisted])  -- use latest version per registration_id at or before the cutoff
checkins(event_id, person_id, registration_id, campaign_id, occurred_at, result[admitted|denied|pending], verification[verified|unverified], source[scanner|manual])  -- one person can have several admissions
campaign_plan(campaign_id, status, budget_inr, target_cost_per_visitor, notes); tasks(id, title, campaign_id, owner_name, due_date, status, priority, source, rationale); decisions(id, campaign_id, decision, rationale, created_at)
Timestamps are timestamptz in IST (+05:30). Always filter by the as-of cutoff ('YYYY-MM-DDT23:59:59+05:30') and person_type='external' for attendee counts.`,
    parameters: { type: "OBJECT", properties: { sql: { type: "STRING" }, purpose: { type: "STRING", description: "One line: what this query answers." } }, required: ["sql"] } },
  { name: "calculate", description: "Exact arithmetic. Use for every sum, difference, ratio, percentage or projection instead of mental math. Supports + - * / ^ ( ) and round, min, max, abs, sqrt, pow, log.",
    parameters: { type: "OBJECT", properties: { expression: { type: "STRING" }, label: { type: "STRING" } }, required: ["expression"] } },
  { name: "propose_task", description: "Draft an execution task for the user to confirm in the UI. Nothing is saved until the user clicks Confirm.",
    parameters: { type: "OBJECT", properties: {
      title: { type: "STRING" }, description: { type: "STRING" }, campaign_id: { type: "STRING", description: "C01.. or empty" },
      owner_name: { type: "STRING" }, due_date: { type: "STRING", description: "YYYY-MM-DD" },
      priority: { type: "STRING", enum: ["high", "medium", "low"] }, rationale: { type: "STRING", description: "The evidence behind the task, with numbers." } },
      required: ["title", "rationale"] } },
  { name: "propose_campaign_change", description: "Draft a campaign decision (scale/change/stop/keep) and optional new planned budget, for the user to confirm in the UI. Nothing changes until the user confirms.",
    parameters: { type: "OBJECT", properties: {
      campaign_id: { type: "STRING" }, decision: { type: "STRING", enum: ["scale", "change", "stop", "keep"] },
      budget_inr: { type: "NUMBER", description: "New planned budget, optional." }, rationale: { type: "STRING" } },
      required: ["campaign_id", "decision", "rationale"] } },
];

async function resolveCampaign(c?: string | null) {
  if (!c) return null;
  const all = await listCampaigns();
  const hit = all.find((x: any) => x.campaign_id.toLowerCase() === c.toLowerCase())
    || all.find((x: any) => x.campaign_name.toLowerCase() === c.toLowerCase())
    || all.find((x: any) => x.campaign_name.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(x.campaign_name.toLowerCase()));
  if (!hit) throw new Error(`No campaign matches "${c}". Campaigns: ${all.map((x: any) => `${x.campaign_id} ${x.campaign_name}`).join("; ")}`);
  return hit.campaign_id as string;
}

const BLOCK = /\b(insert|update|delete|drop|alter|create|grant|revoke|truncate|copy|vacuum|analyze|call|do|execute|prepare|listen|notify|lock|set|reset|comment|security|pg_sleep|pg_read|lo_)\b/i;

export function safeCalc(expr: string) {
  const e = String(expr).replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\^/g, "**");
  const FN = /\b(round|min|max|abs|sqrt|pow|log|floor|ceil)\b/g;
  const cleaned = e.replace(FN, "");
  if (!/^[0-9+\-*/().,\s%e]*$/i.test(cleaned)) throw new Error("Only numbers, operators and round/min/max/abs/sqrt/pow/log/floor/ceil are allowed");
  const round = (x: number, d = 0) => { const f = Math.pow(10, d); return Math.round(x * f) / f; };
  // eslint-disable-next-line no-new-func
  const f = Function("round", "min", "max", "abs", "sqrt", "pow", "log", "floor", "ceil", `"use strict"; return (${e});`);
  const v = f(round, Math.min, Math.max, Math.abs, Math.sqrt, Math.pow, Math.log, Math.floor, Math.ceil);
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("Result is not a finite number");
  return Number(v.toPrecision(12));
}

async function coverage() {
  const a = await db();
  const ev = await getEventInfo();
  const [c] = await a.query(`select
    (select count(*) from campaigns)::int campaigns, (select count(*) from daily_marketing)::int daily_rows,
    (select to_char(min(activity_date),'YYYY-MM-DD') from daily_marketing) daily_from, (select to_char(max(activity_date),'YYYY-MM-DD') from daily_marketing) daily_to,
    (select count(*) from people)::int people, (select count(*) from interactions)::int interactions,
    (select count(*) from registrations)::int registrations, (select count(*) from checkins)::int checkins,
    (select count(*) from targets)::int target_versions`);
  const t = await getTargets("2099-12-31");
  return {
    event: ev, counts: c, target_versions: t.history.map((x: any) => x.target_version),
    definitions: {
      verified_visitor: "Distinct external person with an admitted + verified check-in at or before the cutoff.",
      registration: "Distinct external person with a registration created at or before the cutoff; status = latest history version at the cutoff.",
      attribution: "Registration source campaign (registrations.campaign_id). In this data every person maps to exactly one campaign across people, interactions, registrations and check-ins, so multi-touch attribution is not possible.",
      walk_ins: "Verified visitors without a registration; unattributed (no campaign).",
      spend: "Net posted marketing ledger (debits minus credits) by activity date; negative rows are vendor credits.",
      anonymous_metrics: "Impressions, clicks, sessions, registration starts and reach in daily_marketing are event counts, not unique people; reach cannot be summed into unique people.",
    },
    not_in_data: [
      "Demographics (age, gender, college, year, city/locality) of people",
      "College or club names behind College Partnerships / Community Groups",
      "Per-campaign approved budgets (only the overall marketing budget in targets; app budgets are user-entered plans)",
      "Ticket price, revenue, sponsor money for attendee track, or cost breakdown inside a campaign (e.g. per creator, per ad set)",
      "Venue capacity, weather, competing events, artist line-up or programme content",
      "Survey/NPS or satisfaction data; reasons for cancellation or no-show",
      "Any data after 2025-04-20 or about 2026 (2026 numbers are model outputs from assumptions)",
      "Randomised experiments or holdouts, so causal lift of any campaign or email cannot be measured",
      "Message-level content or creatives",
    ],
    plan_assumptions: ASSUMPTION_NOTES,
  };
}

export async function runTool(name: string, args: any, ctx: { asof: string }) {
  const asof = args?.as_of || ctx.asof;
  switch (name) {
    case "get_overview": {
      const s = await snapshot(asof);
      const { campaigns, ...rest } = s as any;
      return rest;
    }
    case "get_campaign_metrics": {
      const rows = await campaignFunnel(asof);
      const id = await resolveCampaign(args?.campaign);
      return { as_of: asof, event_started: asof >= "2025-04-12", campaigns: id ? rows.filter((r: any) => r.campaign_id === id) : rows };
    }
    case "diagnose_campaigns": return diagnose(asof);
    case "get_trend": {
      const id = await resolveCampaign(args?.campaign);
      return { as_of: asof, grain: args?.grain || "week", campaign_id: id || "all", series: await trend(asof, args?.grain || "week", id) };
    }
    case "engagement_vs_attendance": {
      const id = await resolveCampaign(args?.campaign);
      return engagementVsAttendance(asof, args.signal, id);
    }
    case "get_plan_model": {
      let o: any = {};
      if (args?.overrides_json) { try { o = JSON.parse(args.overrides_json); } catch { throw new Error("overrides_json is not valid JSON"); } }
      const A = { ...DEFAULT_ASSUMPTIONS, ...o, allocation: { ...DEFAULT_ASSUMPTIONS.allocation, ...(o.allocation || {}) } };
      const r = await planWithSensitivity(A);
      const { live_2025, ...rest } = r as any;
      return { assumptions_used: A, ...rest, note: "2026 figures are model outputs: evidence = 2025 channel funnels; everything in assumptions_used is an assumption." };
    }
    case "list_tasks": {
      const id = await resolveCampaign(args?.campaign);
      return listTasks({ status: args?.status, campaign_id: id, owner: args?.owner });
    }
    case "list_campaign_settings": return listCampaigns();
    case "get_data_coverage": return coverage();
    case "query_data": {
      const q = String(args?.sql || "").trim().replace(/;+\s*$/, "");
      if (!/^(select|with)\b/i.test(q)) throw new Error("Only SELECT / WITH queries are allowed");
      if (q.includes(";")) throw new Error("Only one statement is allowed");
      if (BLOCK.test(q)) throw new Error("Query contains a blocked keyword");
      const a = await db();
      const rows = await a.readOnly(`select * from (${q}) q limit 200`);
      return { row_count: rows.length, truncated: rows.length === 200, rows };
    }
    case "calculate": return { expression: args.expression, label: args.label || null, result: safeCalc(args.expression) };
    case "propose_task": {
      const id = args.campaign_id ? await resolveCampaign(args.campaign_id) : null;
      return { proposal: { kind: "task", title: args.title, description: args.description || "", campaign_id: id,
        owner_name: args.owner_name || null, due_date: args.due_date || null, priority: args.priority || "medium",
        rationale: args.rationale, source: "copilot" }, status: "awaiting_user_confirmation" };
    }
    case "propose_campaign_change": {
      const id = await resolveCampaign(args.campaign_id);
      return { proposal: { kind: "campaign_change", campaign_id: id, decision: args.decision,
        budget_inr: args.budget_inr ?? null, rationale: args.rationale }, status: "awaiting_user_confirmation" };
    }
    default: throw new Error(`Unknown tool ${name}`);
  }
}
