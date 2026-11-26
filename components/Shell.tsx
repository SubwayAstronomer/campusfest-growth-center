"use client";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppProvider, useApp, PRESETS } from "./ctx";
import Copilot from "./Copilot";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/diagnose", label: "Diagnose" },
  { href: "/plan", label: "2026 Plan" },
  { href: "/execute", label: "Tasks & Decisions" },
  { href: "/data", label: "Data" },
];

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { asof, setAsof, chatOpen, setChatOpen } = useApp();
  return (
    <div className={`shell ${chatOpen ? "with-chat" : ""}`}>
      <nav className="side">
        <div className="brand">CampusFest Growth Center</div>
        <div className="brand-sub">Attendee growth / North star: unique verified external visitors</div>
        <div className="nav">{NAV.map((n) => <Link key={n.href} href={`${n.href}?asof=${asof}`} className={path === n.href ? "active" : ""}>{n.label}</Link>)}</div>
        <div className="side-foot">Source: CampusFest 2025 synthetic dataset (Jan 15 - Apr 20, 2025). 2026 figures are model outputs.</div>
      </nav>
      <main className="main">
        <div className="topbar">
          <div className="asof" title="Every metric is computed as known at the end of this day (IST). Nothing later leaks in.">
            <span className="small muted">As of</span>
            <input type="date" value={asof} min="2025-01-15" max="2025-04-20" onChange={(e) => setAsof(e.target.value)} aria-label="As-of date" />
          </div>
          <div className="row">{PRESETS.map((p) => <button key={p.date} className={`chip ${asof === p.date ? "on" : ""}`} onClick={() => setAsof(p.date)}>{p.label}</button>)}</div>
          <div className="spacer" />
          {!chatOpen && <button className="primary" onClick={() => setChatOpen(true)}>Open AI analyst</button>}
        </div>
        {children}
      </main>
      {chatOpen && <Copilot />}
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  return <AppProvider><Frame>{children}</Frame></AppProvider>;
}
