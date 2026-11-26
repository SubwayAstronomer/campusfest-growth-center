// Loads the de-duplicated CampusFest 2025 source data (data/seed.json) into the database.
// Bulk loads one statement per table with json_populate_recordset, so a full reset takes seconds.
import fs from "node:fs";
import path from "node:path";
import type { Adapter } from "./db";

const ORDER = [
  "checkins", "registration_history", "registrations", "interactions", "people",
  "daily_marketing", "campaign_plan", "tasks", "decisions", "change_log", "campaigns", "targets", "event",
];

const MAP: Record<string, string> = {
  event: "event", targets: "targets", campaigns: "campaigns", daily: "daily_marketing",
  people: "people", interactions: "interactions", registrations: "registrations",
  reg_history: "registration_history", checkins: "checkins",
};

function loadSeed(): Record<string, any[]> {
  const p = path.join(process.cwd(), "data", "seed.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export async function seedAll(a: Adapter) {
  const seed = loadSeed();
  await a.exec(`truncate ${ORDER.join(", ")} restart identity cascade`);
  for (const r of seed.daily) r.activity_date = String(r.activity_date).slice(0, 10);
  for (const r of seed.event) {
    r.history_start = String(r.history_start).slice(0, 10);
    r.history_end = String(r.history_end).slice(0, 10);
  }
  for (const key of ["event", "targets", "campaigns", "daily", "people", "interactions",
    "registrations", "reg_history", "checkins"]) {
    const table = MAP[key];
    await a.query(
      `insert into ${table} select * from json_populate_recordset(null::${table}, $1::text::json)`,
      [JSON.stringify(seed[key])],
    );
  }
  // Campaign plan overlay. The source has no per-campaign budget, so the default
  // allocation equals 2025 posted net spend (rounded); users edit it in the app.
  await a.query(`
    insert into campaign_plan (campaign_id, status, budget_inr, notes)
    select c.campaign_id, 'active',
           (round(coalesce(sum(d.marketing_spend_inr), 0) / 1000.0) * 1000)::int,
           'Default budget = 2025 posted net spend (source has no per-campaign budget).'
    from campaigns c left join daily_marketing d on d.campaign_id = c.campaign_id
    group by c.campaign_id`);
  await a.query(`
    insert into tasks (title, description, campaign_id, owner_name, due_date, status, priority, source, rationale) values
    ('Shortlist 40 Bengaluru colleges for squad-pass pilot', 'Rank clubs by 2025 partnership show rate and size; book intro calls.', 'C04', 'Meera Iyer', '2026-12-10', 'doing', 'high', 'manual', 'College Partnerships: 86% show rate, lowest cost per verified visitor after referrals.'),
    ('Rewrite creator contracts to pay per verified scan', 'Unique QR per creator; fee only on admitted+verified check-in.', 'C03', 'Nisha Rao', '2026-12-15', 'todo', 'high', 'manual', 'Creator Partners cost Rs 337 per verified visitor in 2025, 50% show rate.'),
    ('Turn off broad paid-social awareness ad sets', 'Keep only retargeting of identified, unregistered leads.', 'C02', 'Arjun Verma', '2026-12-05', 'todo', 'medium', 'manual', 'Paid Social: 34% of spend, 17% of verified visitors, most opt-outs.'),
    ('Set up WhatsApp reminder flow with holdout group', '20% random holdout to measure show-rate lift honestly.', null, 'Dev Malhotra', '2026-12-20', 'todo', 'high', 'manual', 'Nurture email showed no show-rate difference (69.0% vs 68.7%).')`);
  await a.query(`insert into change_log (entity, entity_id, action, detail) values ('dataset', 'all', 'reset', $1::text::jsonb)`,
    [JSON.stringify({ note: "Loaded original CampusFest 2025 source data" })]);
}
