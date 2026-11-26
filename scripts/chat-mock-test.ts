import { chat } from "../lib/copilot/gemini";
(async () => {
  const r = await chat([{ role: "user", content: "How many visitors?" }], "2025-04-20", "overview");
  console.log(r.model, "|", r.text); console.log(r.traces.map((t: any) => `${t.name}:${t.ok}:${t.summary}`).join(" ; "));
  process.exit(0);
})();
