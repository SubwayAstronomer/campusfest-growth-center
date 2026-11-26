// Compares the app metrics layer against golden numbers from the Python reference engine.
import fs from "node:fs";
import { snapshot } from "../lib/metrics";

const golden = JSON.parse(fs.readFileSync("data/golden_numbers.json", "utf8"));
const KEYS: [string, string][] = [
  ["identified_people", "identified_people"], ["registered_people", "registered_people"],
  ["confirmed_people", "confirmed_people"], ["cancelled", "cancelled"], ["waitlisted", "waitlisted"],
  ["verified_visitors", "verified_visitors"], ["spend_inr", "spend_inr"], ["opt_outs", "opt_outs"],
  ["impressions", "impressions"], ["clicks", "clicks"],
];
async function main() {
  let fails = 0, checks = 0;
  for (const [date, g] of Object.entries<any>(golden)) {
    if (date.startsWith("_")) continue;
    const s = await snapshot(date);
    const tot: [string, number, number][] = [
      ["identified", s.totals.identified_external_people, g.identified_external_people],
      ["registered", s.totals.registered_external_people, g.registered_external_people],
      ["visitors", s.totals.verified_external_visitors, g.verified_external_visitors],
      ["walkins", s.totals.walk_in_visitors_unattributed, g.walk_in_visitors_unattributed],
      ["spend", s.totals.spend_inr, g.spend_inr],
      ["goal_visitors", s.goals?.visitors ?? -1, g.goals.unique_external_visitors_goal],
    ];
    for (const [k, a, b] of tot) { checks++; if (a !== b) { fails++; console.log("FAIL", date, k, a, b); } }
    for (const gc of g.campaigns) {
      const c = s.campaigns.find((x: any) => x.campaign_id === gc.campaign_id);
      for (const [ka, kb] of KEYS) { checks++; if (c[ka] !== gc[kb]) { fails++; console.log("FAIL", date, gc.campaign_name, ka, c[ka], gc[kb]); } }
    }
  }
  console.log(`golden check: ${checks - fails}/${checks} passed`);
  process.exit(fails ? 1 : 0);
}
main();
