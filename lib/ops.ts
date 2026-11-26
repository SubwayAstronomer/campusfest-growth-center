// Write operations (campaigns, plan, tasks, decisions, source data edits), each logged to change_log.
import { db } from "./db";

const STATUSES = ["active", "scaling", "testing", "paused", "stopped"];
const TASK_STATUS = ["todo", "doing", "blocked", "done"];
const PRIORITY = ["high", "medium", "low"];

async function log(entity: string, id: string, action: string, detail: any) {
  const a = await db();
  await a.query(`insert into change_log (entity, entity_id, action, detail) values ($1,$2,$3,$4::text::jsonb)`,
    [entity, id, action, JSON.stringify(detail ?? {})]);
}

export async function listCampaigns() {
  const a = await db();
  return a.query(`select c.*, p.status plan_status, p.budget_inr, p.target_cost_per_visitor, p.notes, p.updated_at plan_updated_at
    from campaigns c left join campaign_plan p using (campaign_id) order by c.campaign_id`);
}

export async function createCampaign(b: any) {
  if (!b.campaign_name) throw new Error("campaign_name is required");
  const a = await db();
  const [{ next }] = await a.query(`select 'C' || lpad((coalesce(max(substring(campaign_id from 2)::int),0)+1)::text, 2, '0') next
    from campaigns where campaign_id ~ '^C[0-9]+$'`);
  await a.query(`insert into campaigns (campaign_id, campaign_name, channel, target_audience, objective, owner_name, created_at, planned_start_at, planned_end_at)
    values ($1,$2,$3,$4,$5,$6, now(), $7, $8)`,
    [next, b.campaign_name, b.channel || "other", b.target_audience || null, b.objective || null, b.owner_name || null,
      b.planned_start_at || null, b.planned_end_at || null]);
  await a.query(`insert into campaign_plan (campaign_id, status, budget_inr, notes) values ($1,$2,$3,$4)`,
    [next, STATUSES.includes(b.status) ? b.status : "testing", b.budget_inr ?? 0, b.notes || null]);
  await log("campaign", next, "create", b);
  return { campaign_id: next };
}

export async function updateCampaign(id: string, b: any) {
  const a = await db();
  const cur = await a.query(`select 1 from campaigns where campaign_id=$1`, [id]);
  if (!cur.length) throw new Error(`Campaign ${id} not found`);
  const cf = ["campaign_name", "channel", "owner_name", "target_audience", "objective"].filter((k) => k in b);
  for (const k of cf) await a.query(`update campaigns set ${k}=$1 where campaign_id=$2`, [b[k], id]);
  if ("status" in b && !STATUSES.includes(b.status)) throw new Error(`status must be one of ${STATUSES.join(", ")}`);
  const pf = ["status", "budget_inr", "target_cost_per_visitor", "notes"].filter((k) => k in b);
  for (const k of pf) await a.query(`update campaign_plan set ${k}=$1, updated_at=now() where campaign_id=$2`,
    [k === "budget_inr" || k === "target_cost_per_visitor" ? (b[k] === null || b[k] === "" ? null : Math.round(Number(b[k]))) : b[k], id]);
  await log("campaign", id, "update", b);
  return { ok: true };
}

export async function listTasks(f: { status?: string | null; campaign_id?: string | null; owner?: string | null } = {}) {
  const a = await db();
  const w: string[] = []; const p: any[] = [];
  if (f.status) { p.push(f.status); w.push(`t.status = $${p.length}`); }
  if (f.campaign_id) { p.push(f.campaign_id); w.push(`t.campaign_id = $${p.length}`); }
  if (f.owner) { p.push(`%${f.owner}%`); w.push(`t.owner_name ilike $${p.length}`); }
  return a.query(`select t.*, to_char(t.due_date,'YYYY-MM-DD') due_date, c.campaign_name from tasks t
    left join campaigns c using (campaign_id) ${w.length ? "where " + w.join(" and ") : ""}
    order by case t.status when 'blocked' then 0 when 'doing' then 1 when 'todo' then 2 else 3 end,
    case t.priority when 'high' then 0 when 'medium' then 1 else 2 end, t.due_date nulls last, t.id`, p);
}

function cleanTask(b: any, partial = false) {
  const o: any = {};
  if (!partial || "title" in b) { if (!b.title) throw new Error("title is required"); o.title = String(b.title).slice(0, 200); }
  for (const k of ["description", "owner_name", "rationale"]) if (k in b) o[k] = b[k] ? String(b[k]) : null;
  if ("campaign_id" in b) o.campaign_id = b.campaign_id || null;
  if ("due_date" in b) {
    if (b.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(b.due_date)) throw new Error("due_date must be YYYY-MM-DD");
    o.due_date = b.due_date || null;
  }
  if ("status" in b) { if (!TASK_STATUS.includes(b.status)) throw new Error(`status must be ${TASK_STATUS.join("|")}`); o.status = b.status; }
  if ("priority" in b) { if (!PRIORITY.includes(b.priority)) throw new Error(`priority must be ${PRIORITY.join("|")}`); o.priority = b.priority; }
  if ("source" in b) o.source = ["manual", "copilot", "rule"].includes(b.source) ? b.source : "manual";
  return o;
}

export async function createTask(b: any) {
  const o = cleanTask(b);
  const a = await db();
  if (o.campaign_id) {
    const c = await a.query(`select 1 from campaigns where campaign_id=$1`, [o.campaign_id]);
    if (!c.length) throw new Error(`Unknown campaign_id ${o.campaign_id}`);
  }
  const keys = Object.keys(o);
  const [r] = await a.query(`insert into tasks (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
    keys.map((k) => o[k]));
  await log("task", String(r.id), "create", o);
  return { id: r.id };
}

export async function updateTask(id: number, b: any) {
  const o = cleanTask(b, true);
  const a = await db();
  const keys = Object.keys(o);
  if (!keys.length) return { ok: true };
  const r = await a.query(`update tasks set ${keys.map((k, i) => `${k}=$${i + 1}`).join(",")}, updated_at=now() where id=$${keys.length + 1} returning id`,
    [...keys.map((k) => o[k]), id]);
  if (!r.length) throw new Error(`Task ${id} not found`);
  await log("task", String(id), "update", o);
  return { ok: true };
}

export async function deleteTask(id: number) {
  const a = await db();
  await a.query(`delete from tasks where id=$1`, [id]);
  await log("task", String(id), "delete", {});
  return { ok: true };
}

export async function listDecisions() {
  const a = await db();
  return a.query(`select d.*, c.campaign_name from decisions d left join campaigns c using (campaign_id) order by d.created_at desc limit 200`);
}

export async function createDecision(b: any) {
  if (!["scale", "change", "stop", "keep"].includes(b.decision)) throw new Error("decision must be scale|change|stop|keep");
  const a = await db();
  const [r] = await a.query(`insert into decisions (campaign_id, decision, rationale, evidence, source) values ($1,$2,$3,$4::text::jsonb,$5) returning id`,
    [b.campaign_id || null, b.decision, b.rationale || null, JSON.stringify(b.evidence ?? null), b.source || "manual"]);
  const map: any = { scale: "scaling", stop: "stopped", change: "testing", keep: "active" };
  if (b.campaign_id && b.apply_status !== false) await updateCampaign(b.campaign_id, { status: map[b.decision] });
  await log("decision", String(r.id), "create", b);
  return { id: r.id };
}

// ---------- source data edits ----------
const DAILY_NUM = ["impressions", "clicks", "reported_reach", "landing_page_sessions", "registration_starts", "marketing_spend_inr"];

export async function listDaily(campaignId?: string | null, limit = 500) {
  const a = await db();
  return a.query(`select d.activity_id, d.campaign_id, c.campaign_name, to_char(d.activity_date,'YYYY-MM-DD') activity_date,
    ${DAILY_NUM.join(", ")}, d.platform from daily_marketing d join campaigns c using (campaign_id)
    ${campaignId ? "where d.campaign_id=$2" : ""} order by d.activity_date desc, d.campaign_id limit $1`,
    campaignId ? [limit, campaignId] : [limit]);
}

export async function upsertDaily(b: any, id?: string) {
  const a = await db();
  const vals: any = {};
  for (const k of DAILY_NUM) if (k in b) {
    const v = Number(b[k]);
    if (!Number.isFinite(v)) throw new Error(`${k} must be a number`);
    if (k !== "marketing_spend_inr" && v < 0) throw new Error(`${k} cannot be negative`);
    vals[k] = Math.round(v);
  }
  if (id) {
    const keys = Object.keys(vals);
    if ("activity_date" in b) { vals.activity_date = b.activity_date; keys.push("activity_date"); }
    if (!keys.length) return { ok: true };
    const r = await a.query(`update daily_marketing set ${keys.map((k, i) => `${k}=$${i + 1}`).join(",")} where activity_id=$${keys.length + 1} returning activity_id`,
      [...keys.map((k) => vals[k]), id]);
    if (!r.length) throw new Error(`Row ${id} not found`);
    await log("daily_marketing", id, "update", vals);
    return { ok: true };
  }
  if (!b.campaign_id || !b.activity_date) throw new Error("campaign_id and activity_date are required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.activity_date)) throw new Error("activity_date must be YYYY-MM-DD");
  const newId = `AD-${b.campaign_id}-U${Date.now().toString(36)}`;
  await a.query(`insert into daily_marketing (activity_id, campaign_id, activity_date, ${DAILY_NUM.join(",")}, platform)
    values ($1,$2,$3,${DAILY_NUM.map((_, i) => `$${i + 4}`).join(",")}, 'manual entry')`,
    [newId, b.campaign_id, b.activity_date, ...DAILY_NUM.map((k) => vals[k] ?? 0)]);
  await log("daily_marketing", newId, "create", { ...vals, campaign_id: b.campaign_id, activity_date: b.activity_date });
  return { activity_id: newId };
}

export async function deleteDaily(id: string) {
  const a = await db();
  await a.query(`delete from daily_marketing where activity_id=$1`, [id]);
  await log("daily_marketing", id, "delete", {});
  return { ok: true };
}

export async function addTargetVersion(b: any) {
  const a = await db();
  if (!b.target_version || !b.effective_at) throw new Error("target_version and effective_at are required");
  const eff = /^\d{4}-\d{2}-\d{2}$/.test(b.effective_at) ? `${b.effective_at}T09:00:00+05:30` : b.effective_at;
  await a.query(`insert into targets values ($1,$2,$3,$4,$5,$6)`, [b.target_version, eff,
    Math.round(+b.identified_external_people_goal), Math.round(+b.registration_goal),
    Math.round(+b.unique_external_visitors_goal), Math.round(+b.marketing_budget_inr)]);
  await log("targets", b.target_version, "create", b);
  return { ok: true };
}

export async function listChanges(limit = 100) {
  const a = await db();
  return a.query(`select * from change_log order by id desc limit $1`, [limit]);
}
