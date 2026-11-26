-- CampusFest Growth Center schema (Postgres / Supabase)
-- Source tables mirror the supplied dataset after de-duplication of exact repeated IDs.

create table if not exists event (
  event_name text primary key,
  history_start date, history_end date,
  event_starts_at timestamptz, event_ends_at timestamptz,
  timezone text, currency text, fictional boolean
);

create table if not exists targets (
  target_version text primary key,
  effective_at timestamptz not null,
  identified_external_people_goal int,
  registration_goal int,
  unique_external_visitors_goal int,
  marketing_budget_inr int
);

create table if not exists campaigns (
  campaign_id text primary key,
  campaign_name text not null,
  channel text, target_audience text, objective text,
  owner_name text, owner_id text,
  created_at timestamptz, planned_start_at timestamptz, planned_end_at timestamptz
);

create table if not exists daily_marketing (
  activity_id text primary key,
  campaign_id text not null references campaigns(campaign_id) on delete cascade,
  activity_date date not null,
  impressions int default 0, clicks int default 0, reported_reach int default 0,
  landing_page_sessions int default 0, registration_starts int default 0,
  marketing_spend_inr int default 0,
  platform text
);
create index if not exists daily_campaign_idx on daily_marketing(campaign_id, activity_date);

create table if not exists people (
  person_id text primary key,
  person_name text, person_type text, first_seen_at timestamptz,
  first_touch_source text, first_campaign_id text, owner_id text
);

create table if not exists interactions (
  interaction_id text primary key,
  person_id text, campaign_id text, occurred_at timestamptz,
  event_type text, detail text
);
create index if not exists interactions_person_idx on interactions(person_id);

create table if not exists registrations (
  registration_id text primary key,
  person_id text, campaign_id text, registered_at timestamptz
);

create table if not exists registration_history (
  history_id text primary key,
  registration_id text, person_id text, campaign_id text,
  effective_at timestamptz, status text
);
create index if not exists rh_reg_idx on registration_history(registration_id, effective_at);

create table if not exists checkins (
  event_id text primary key,
  person_id text, registration_id text, campaign_id text,
  occurred_at timestamptz, result text, verification text, source text
);

-- ---------------- application tables ----------------
create table if not exists campaign_plan (
  campaign_id text primary key references campaigns(campaign_id) on delete cascade,
  status text not null default 'active',          -- active | scaling | testing | paused | stopped
  budget_inr int,                                  -- planned allocation (not in source data)
  target_cost_per_visitor int,
  notes text,
  updated_at timestamptz default now()
);

create table if not exists tasks (
  id serial primary key,
  title text not null,
  description text,
  campaign_id text references campaigns(campaign_id) on delete set null,
  owner_name text,
  due_date date,
  status text not null default 'todo',             -- todo | doing | blocked | done
  priority text not null default 'medium',         -- high | medium | low
  source text not null default 'manual',           -- manual | copilot | rule
  rationale text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists decisions (
  id serial primary key,
  campaign_id text references campaigns(campaign_id) on delete set null,
  decision text not null,                          -- scale | change | stop | keep
  rationale text,
  evidence jsonb,
  source text default 'manual',
  created_at timestamptz default now()
);

create table if not exists change_log (
  id serial primary key,
  entity text, entity_id text, action text, detail jsonb,
  created_at timestamptz default now()
);

create table if not exists settings (
  key text primary key,
  value jsonb
);
