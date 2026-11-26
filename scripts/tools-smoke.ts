import { runTool } from "../lib/copilot/tools";
(async () => {
  const ctx = { asof: "2025-04-20" };
  const t = async (n: string, a: any) => { try { const r = await runTool(n, a, ctx); console.log("OK", n, JSON.stringify(r).slice(0, 260)); } catch (e: any) { console.log("ERR", n, e.message); } };
  await t("get_overview", { as_of: "2025-03-15" });
  await t("get_campaign_metrics", { campaign: "paid" });
  await t("diagnose_campaigns", {});
  await t("engagement_vs_attendance", { signal: "nurture_email_opened" });
  await t("engagement_vs_attendance", { signal: "brochure_download", as_of: "2025-03-01" });
  await t("query_data", { sql: "select campaign_id, count(*) n from checkins where source='manual' group by 1 order by 1" });
  await t("query_data", { sql: "delete from tasks" });
  await t("query_data", { sql: "select 1; drop table tasks" });
  await t("calculate", { expression: "93000/340 - round(19000/275, 2)" });
  await t("calculate", { expression: "process.exit(1)" });
  await t("get_plan_model", { overrides_json: '{"spend_elasticity":0.5}' });
  await t("propose_task", { title: "Cap paid social", campaign_id: "Paid Social", rationale: "x" });
  await t("get_trend", { campaign: "C04" });
  await t("get_data_coverage", {});
})();
