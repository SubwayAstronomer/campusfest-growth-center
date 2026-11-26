// Mock Gemini endpoint: verifies the request shape and replays a function call, then a final answer.
import http from "node:http";
let n = 0;
http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    if (req.url?.startsWith("/models?")) { res.end(JSON.stringify({ models: [{ name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-9.9-flash-lite", supportedGenerationMethods: ["generateContent"] }] })); return; }
    const j = JSON.parse(body); n++;
    const last = j.contents[j.contents.length - 1];
    const ok = j.systemInstruction && j.tools?.[0]?.functionDeclarations?.length === 13;
    if (last.parts[0].functionResponse) {
      const r = last.parts.map((p: any) => p.functionResponse.name).join(",");
      const v = last.parts[0].functionResponse.response.result;
      res.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: `MOCK FINAL from ${r}: visitors=${v.totals?.verified_external_visitors} calc=${last.parts[1]?.functionResponse.response.result.result} shapeOK=${ok} turns=${j.contents.length}` }] } }] }));
    } else {
      res.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [
        { functionCall: { name: "get_overview", args: { as_of: "2025-04-20" } }, thoughtSignature: "sig123" },
        { functionCall: { name: "calculate", args: { expression: "2050/2200" } } },
      ] } }] }));
    }
  });
}).listen(8787, () => console.log("mock on 8787"));
