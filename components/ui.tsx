"use client";
import React from "react";

export const CAMPAIGN_COLORS: Record<string, string> = {
  C01: "#257de0", C02: "#f47230", C03: "#00b894", C04: "#f2a600", C05: "#ee7fac", C06: "#008a17", C07: "#6a4ce2",
};
export const colorFor = (id: string) => CAMPAIGN_COLORS[id] || "#8a8a8a";

export const fmt = {
  n: (v: any) => (v === null || v === undefined || Number.isNaN(v) ? "-" : Math.round(Number(v)).toLocaleString("en-IN")),
  inr: (v: any) => (v === null || v === undefined ? "-" : "₹" + Math.round(Number(v)).toLocaleString("en-IN")),
  inr2: (v: any) => (v === null || v === undefined ? "-" : "₹" + Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })),
  pct: (v: any, d = 1) => (v === null || v === undefined ? "-" : (Number(v) * 100).toFixed(d) + "%"),
  x: (v: any) => (v === null || v === undefined ? "-" : Number(v).toFixed(2) + "x"),
};

export function Verdict({ v }: { v: string }) {
  const cls = v === "scale" ? "b-scale" : v === "stop" ? "b-stop" : v === "change" ? "b-change" : "b-keep";
  const icon = v === "scale" ? "↑" : v === "stop" ? "■" : v === "change" ? "↻" : "•";
  return <span className={`badge ${cls}`}>{icon} {v}</span>;
}

export function Status({ s }: { s: string }) {
  const cls = s === "scaling" ? "b-scale" : s === "stopped" ? "b-stop" : s === "paused" || s === "testing" ? "b-change" : "b-keep";
  return <span className={`badge ${cls}`}>{s}</span>;
}

export function Kpi({ label, value, sub, progress, tag }: { label: string; value: React.ReactNode; sub?: React.ReactNode; progress?: number | null; tag?: React.ReactNode }) {
  return (
    <div className="card kpi">
      <div className="between"><span className="label">{label}</span>{tag}</div>
      <div className="value num">{value}</div>
      {sub && <div className="sub">{sub}</div>}
      {progress !== undefined && progress !== null && (
        <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${Math.min(100, progress * 100)}%`, background: progress >= 1 ? "var(--good)" : progress >= 0.85 ? "var(--accent)" : "var(--serious)" }} />
        </div>
      )}
    </div>
  );
}

export function Loading({ what = "data" }: { what?: string }) {
  return <div className="muted small">Loading {what}<span className="dots" /></div>;
}
export function ErrorBox({ e }: { e: string | null }) {
  return e ? <div className="alert crit"><span className="icon">!</span><div>{e}</div></div> : null;
}
export function Dot({ c }: { c: string }) {
  return <i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: c, marginRight: 6 }} />;
}
