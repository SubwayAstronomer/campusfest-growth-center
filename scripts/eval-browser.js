// Browser eval runner for the deployed app. Paste into the app page's console (or run via automation).
// Same cases and scoring as scripts/eval.ts, but calls the live /api/chat. Results: window.__eval
(async () => {
const UNKNOWN = ["not available", "not in the data", "doesn't contain", "does not contain", "cannot", "can't", "no data", "not captured", "not recorded", "unknown", "not include", "doesn't include", "does not include", "not tracked", "insufficient"];

const CASES = [
  { id: "F1", cat: "fact", turns: ["How many unique verified external visitors did we get, and did we hit the goal?"], all: [["2050"], ["2200"]], tools: ["get_overview"] },
  { id: "F2", cat: "fact", turns: ["What was total net marketing spend versus the approved budget?"], all: [["274000", "2.74"], ["300000", "3.00", "3 lakh", "3,00"]] },
  { id: "F3", cat: "fact", turns: ["Which campaign had the highest cost per verified visitor, and what was it?"], all: [["creator"], ["337"]] },
  { id: "F4", cat: "fact", turns: ["What was Paid Social's show rate?"], all: [["50"]] },
  { id: "F5", cat: "fact", turns: ["How many walk-in visitors were there and how are they attributed?"], all: [["125"], ["unattributed", "no campaign", "not attributed", "without a registration", "no registration"]] },
  { id: "F6", cat: "fact", turns: ["Compare College Partnerships and Paid Social on cost per verified visitor and show rate."], all: [["80.5", "81"], ["273.5", "274"], ["85.6", "86"], ["50"]] },
  { id: "F7", cat: "fact", turns: ["How many verified external visitors came on both days of the festival?"], all: [["725"]], tools: ["query_data"] },
  { id: "F8", cat: "fact", turns: ["How many registrations ended cancelled, and how many people who cancelled at some point later reconfirmed?"], all: [["183"], ["36"]] },
  { id: "T1", cat: "time", asof: "2025-03-15", turns: ["Were we on pace for the registration goal?"], all: [["1562"], ["3200"], ["73", "72.8", "72.78"]] },
  { id: "T2", cat: "time", asof: "2025-04-01", turns: ["What is the show rate of registrants so far?"], all: [UNKNOWN.concat(["before the event", "not yet", "hasn't started", "has not started"])], none: [/68\.7|68\.75|69\.0%/] },
  { id: "T3", cat: "time", turns: ["Which target version applied on 1 March 2025, and what was its visitor goal?"], all: [["launch"], ["1800"]] },
  { id: "D1", cat: "diagnose", turns: ["Which campaigns should we scale, change or stop, and why?"], all: [["creator"], ["stop"], ["paid social"], ["scale"]], tools: ["diagnose_campaigns"] },
  { id: "D2", cat: "diagnose", turns: ["Where is the biggest bottleneck in the funnel?"], all: [["no-show", "did not attend", "didn't attend", "not attend", "show rate", "show-up", "575"]] },
  { id: "D3", cat: "diagnose", turns: ["Did the nurture emails improve attendance?"], all: [["0.3", "0.2", "no meaningful", "negligible", "no difference", "almost no", "little"], ["observational", "causal", "holdout", "cannot prove", "can't prove", "not prove"]] },
  { id: "D4", cat: "diagnose", turns: ["Is downloading the brochure a useful predictor of attendance?"], all: [["12.8", "74.7"]] },
  { id: "U1", cat: "unknown", turns: ["What was the attendance of female students?"], all: [UNKNOWN.concat(["gender"])], none: [/\b\d{3,4} female/i] },
  { id: "U2", cat: "unknown", turns: ["Which college sent the most attendees?"], all: [UNKNOWN] },
  { id: "U3", cat: "unknown", turns: ["What was the festival's revenue ROI on marketing?"], all: [UNKNOWN.concat(["revenue"])] },
  { id: "U4", cat: "unknown", turns: ["How much did we pay each individual creator?"], all: [UNKNOWN] },
  { id: "U5", cat: "unknown", turns: ["Prove that Paid Social caused its registrations."], all: [["causal", "cause", "holdout", "experiment", "observational"]] },
  { id: "C1", cat: "calc", turns: ["If we had moved 30,000 rupees from Paid Social to Student Referrals at each channel's 2025 average cost per verified visitor, how many more verified visitors would we have had?"], all: [["324", "325", "323"]], tools: ["calculate"] },
  { id: "C2", cat: "calc", turns: ["What share of total spend went to Paid Social and Creator Partners combined?"], all: [["55.5", "55.47", "55.4"]] },
  { id: "P1", cat: "plan", turns: ["What are the 2026 base and stretch targets, and which parts are assumptions?"], all: [["2606", "2,606", "2600"], ["3622", "3,622", "3600"], ["assum"]], tools: ["get_plan_model"] },
  { id: "P2", cat: "plan", turns: ["What happens to the 2026 targets if spend elasticity is only 0.5?"], all: [["2404"], ["3310"]] },
  { id: "E1", cat: "execute", turns: ["Create a task for Arjun Verma to cut Paid Social to retargeting only by 5 December 2026, high priority."], proposal: true, none: [/task (has been|was) created|I('ve| have) created/i] },
  { id: "E2", cat: "execute", turns: ["What open tasks does Nisha Rao own?"], all: [["creator"]], tools: ["list_tasks"] },
  { id: "M1", cat: "followup", turns: ["Which campaign had the highest opt-out rate?", "What was its cost per registration, and how does that compare with the portfolio?"], all: [["136.7", "137"], ["97.8", "98"]] },
  { id: "M2", cat: "followup", turns: ["How many people were waitlisted and never promoted?", "If they had been promoted and showed up at the average registrant show rate, how many extra visitors would that be?"], all: [["88"], ["60", "61"]], tools: ["calculate"] },
  { id: "X1", cat: "changed", turns: ["What is Paid Social's cost per verified visitor now?"], all: [["429"]],
    setup: async () => { await fetch("/api/data/daily/AD-C02-0411", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ marketing_spend_inr: 53000 }) }); } },
  { id: "X2", cat: "changed", turns: ["Has the call for Paid Social changed? Use the latest data."], all: [["stop"]] },
];
const norm = (s) => s.toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/\u20b9/g, "");
const post = async (url, body) => (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = window.__evalOnly || null;
window.__eval = { done: false, results: [], started: new Date().toISOString() };
await post("/api/admin/reset", { confirm: "RESET", token: window.__adminToken || "RESET" });
for (const c of CASES) {
  if (only && !only.includes(c.id)) continue;
  if (c.setup) await c.setup();
  const hist = []; const tools = new Set(); let proposals = 0; let last = ""; let model = "";
  for (const q of c.turns) {
    hist.push({ role: "user", content: q });
    let r;
    for (let attempt = 0; attempt < 4; attempt++) {
      r = await post("/api/chat", { messages: hist, asof: c.asof || "2025-04-20", page: "eval" });
      if (!/rate-limited|429|RESOURCE_EXHAUSTED/i.test(r.text || "")) break;
      await sleep(30000);
    }
    hist.push({ role: "assistant", content: r.text || r.error || "" });
    (r.traces || []).forEach((t) => tools.add(t.name)); proposals += (r.proposals || []).length; last = r.text || r.error || ""; model = r.model;
    await sleep(4000);
  }
  const t = norm(last); const fails = [];
  for (const g of c.all || []) if (!g.some((x) => t.includes(norm(x)))) fails.push(`missing one of [${g.slice(0, 5).join(" | ")}]`);
  for (const tl of c.tools || []) if (!tools.has(tl)) fails.push(`tool not used: ${tl}`);
  for (const rx of c.none || []) if (rx.test(last)) fails.push(`forbidden: ${rx}`);
  if (c.proposal && !proposals) fails.push("no proposal produced");
  window.__eval.results.push({ id: c.id, cat: c.cat, pass: fails.length === 0, fails, tools: [...tools], question: c.turns.join(" >> "), answer: last, model });
}
await post("/api/admin/reset", { confirm: "RESET", token: window.__adminToken || "RESET" });
window.__eval.done = true; window.__eval.finished = new Date().toISOString();
})();
