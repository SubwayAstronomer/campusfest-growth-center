# CampusFest Growth Center: Attendee Growth (Challenge A), Bengaluru

**RISA Labs Growth APM assignment. Mithun M R, IIT Madras.**

| Deliverable | Where |
|---|---|
| 3-slide strategy (PDF) | `docs/RISA_Growth_APM_Mithun_MR.pdf` |
| Working product | Live link: _added at deploy_ (dashboard, campaign + task manager, AI Growth Analyst) |
| This README | Research, assumptions, calculations, sources, framework, setup, tools, tests, limitations |

**North star: unique verified external visitors.** That means distinct external people with an *admitted + verified* check-in. It is not registrations, clicks or reach.

---

## 1. The one-paragraph answer

In 2025 CampusFest got **2,050 verified visitors** against a revised goal of 2,200, spending **Rs 2.74L** of a Rs 3.0L budget. The data shows the problem was **not reach but allocation and show-up**. Paid Social and Creator Partners took **55% of spend** but delivered **25% of visitors**, and only **50%** of their registrants showed up. Partnerships, referrals and organic cost **Rs 69-81 per verified visitor**, against **Rs 274-337**. **875 of 2,800 registrants never arrived.** For 2026 in Bengaluru, with the **same Rs 3.0L**, the base case is **~2,600 visitors (+27%)** from reallocation alone, and the stretch case is **~3,600 (+77%)** from five bets. The stretch stays under a venue ceiling of ~4,400 unique visitors.

## 2. City choice: Bengaluru

- **Largest college base of any Indian district:** Bengaluru Urban has 1,148 colleges (AISHE 2023-24), ahead of Jaipur (742), Pune (517) and Hyderabad (465).
- **Audience size:** Karnataka colleges average 433 students each (AISHE 2023-24), so roughly 1,148 x 433 = **~4.97 lakh college students** in Bengaluru Urban colleges alone. An older press estimate puts it at 6.6 lakh. A 3,600-visitor stretch target is **~0.7%** of that pool, so the plan is limited by budget and conversion, not by audience size.
- **Comparable fests:** Mount Carmel's Cul-Ah (10,000 footfall), IIIT-B Synergy (2,400+), ABBS Regalia (2,000+). A 2,600-3,600 target fits the mid-to-large tier.
- **Why it suits this plan:** the colleges are many and small (433 students on average vs 670 nationally). That favours the club/college-partnership and referral mechanics the data says work best over mass media.

## 3. What the 2025 data says (evidence)

All figures are computed by `scripts/engine.py` (Python reference) and reproduced exactly by the app's SQL layer (608/608 checks, see section 9).

### 3.1 Data rules applied (from the dataset Read me)
- Exact repeated IDs dropped: **2** daily rows, **4** registration-history rows, **20** check-in rows. Interactions, people and registrations had none.
- People types: 3,625 external, 40 internal, 10 staff, 10 test. Only **external** people count toward targets.
- Attendance = **admitted + verified** check-ins, counted per distinct person. 50 denied and 30 pending/unverified check-ins are excluded. **725** visitors came both days, so they count once. **165** verified visitors appear only in *manual* gate records, so a scanner-only count would undercount.
- Status = **latest history version at or before the snapshot**. Snapshots end at 23:59:59 IST on the selected date, so no later outcome leaks into an earlier date. Targets switch from the launch plan (1,800 visitors, Rs 2.4L) to the revised plan (2,200, Rs 3.0L) on 15 Mar 2025, 09:00.
- Daily marketing metrics (impressions, clicks, sessions, starts, reach) are **anonymous event counts**. They are never summed into "people".
- **Attribution:** every person maps to exactly one campaign in people, interactions, registrations and check-ins (verified: 0 mismatches). Registration-source attribution is therefore the only defensible definition, and multi-touch is impossible. The **125 walk-ins** are unattributed.

### 3.2 Channel scorecard (final, 2025-04-20)

| Campaign | Spend | Registered | Verified visitors | Show rate | Cost / registration | Cost / verified visitor | Opt-outs |
|---|---:|---:|---:|---:|---:|---:|---:|
| Student Referrals | 19,000 | 350 | 275 | 78.6% | 54 | **69** | 14 |
| Organic Search | 14,000 | 250 | 195 | 78.0% | 56 | **72** | 11 |
| College Partnerships | 31,000 | 450 | 385 | **85.6%** | 69 | **81** | 16 |
| Community Groups | 16,000 | 200 | 165 | 82.5% | 80 | 97 | 10 |
| Campus Ambassadors | 42,000 | 520 | 390 | 75.0% | 81 | 108 | 18 |
| Paid Social | 93,000 | 680 | 340 | **50.0%** | 137 | **274** | **117** |
| Creator Partners | 59,000 | 350 | 175 | **50.0%** | 169 | **337** | 43 |
| **Total** | **274,000** | **2,800** | **1,925 + 125 walk-ins = 2,050** | 68.75% | 98 | 142 (attributed) / 134 (all) | 229 |

### 3.3 Five findings that drive the strategy
1. **Registration-based CAC hid the problem until event day.** On 15 Mar 2025, Paid Social's cost per registration was 1.00x the portfolio average, a "keep". Its 50% show rate only became visible at the gate. **The team needs a pre-event proxy for show-up.** That is why the Show-Up Engine and intent scoring exist.
2. **Paid Social fatigues, partnerships and referrals compound.** Paid Social's identified people per Rs 1k fell from ~16.9 (week of 27 Jan) to ~6.1 (week of 24 Mar). College Partnerships and Referrals produced most of their registrations in the last 4 weeks. So the plan starts partnerships early and keeps paid media late and short.
3. **The nurture email had no measurable effect.** It went to 700 registrants: show rate 69.0% vs 68.7% for the rest. It also went to 700 unregistered leads, and **0 of them registered** (526 opened, 176 clicked, 160 opted out). The data is observational, but it gives no reason to fund email.
4. **Intent signals predict attendance.** Brochure downloaders showed up at 74.7% vs 61.9% (+12.8pp). Question askers showed up at 79.4% vs 68.0% (+11.4pp). These become inputs to a show-up score.
5. **Operational leaks:**
   - 88 waitlisted registrants were never promoted (only 1 of 89 ever was).
   - 183 registrations ended cancelled. Of 219 people who cancelled at some point, 36 reconfirmed (16%), so win-back works.
   - 700 identified leads never registered, and 275 of them started the form.

Pacing note: on 15 Mar the target was raised to 3,200 registrations while the team stood at 1,562 (73% of linear pace) with no reallocation. The final count was 2,800 registrations.

## 4. Target model: how high can we aim?

Implemented in `scripts/model.py` and `lib/plan.ts`; the two produce identical outputs. The app's **2026 Plan** page lets you change every input and re-run.

### 4.1 Evidence vs assumptions

| Input | Value | Type | Source / reasoning |
|---|---|---|---|
| 2025 funnel per channel (spend, registrations, visitors, show rate) | table 3.2 | **Evidence** | Dataset |
| Budget | Rs 3,00,000 | Evidence | 2025 revised approved budget (Targets sheet) |
| Experiment reserve | Rs 25,000 | Assumption | Held back for the Show-Up Engine and tests |
| Spend elasticity b (doubling spend gives 2^b times output) | 0.7 | **Assumption** | 2025 spend moved in only 2-3 steps and is confounded with time, so b cannot be estimated. Sensitivity 0.5-1.0 shown below |
| Promoted-waitlist show rate | 0.70 | Assumption | 2025 registrant average 0.69 |
| No-show reduction from Show-Up Engine | 30% relative | Assumption + benchmark | Median no-show ~28% free vs ~17% paid events (PheedLoop, 1,070 events), a ~39% relative gap. We take 30% because our credit is refundable, not a ticket price |
| Squad uplift (College + Ambassadors registrations) | +25% | Assumption | Group channels already show the best show rates (85.6%) |
| Referral loop multiplier | 1.5x | Assumption | Give-get reward + Day-2 bring-a-friend pass; validated by the k-factor test in section 6 |
| Creator price per verified scan | Rs 150 | Assumption | Contract design; about 0.45x the 2025 creator cost per visitor |
| Warm-lead recovery | 15% of 700 leads | Assumption | 275 of 700 had already started the form (39%) |
| Venue capacity | 3,000 unique / day | Assumption | Confirm with venue. 2025 verified person-days 2,775 (1,430 + 1,345) / 2,050 visitors = 1.354 visits per visitor (evidence), so ceiling = 6,000 / 1.354 = **4,432 unique** |

### 4.2 Calculations
**Channel response:** visitors_2026 = visitors_2025 x (spend_2026 / spend_2025)^b, and likewise for registrations.

| Channel | 2025 spend | 2025 visitors | 2026 spend | Multiplier (b=0.7) | 2026 base visitors | Cost / visitor |
|---|---:|---:|---:|---:|---:|---:|
| College Partnerships | 31,000 | 385 | 70,000 | (70/31)^0.7 = 1.769 | 681 | 103 |
| Student Referrals | 19,000 | 275 | 50,000 | 1.970 | 541 | 92 |
| Campus Ambassadors | 42,000 | 390 | 55,000 | 1.208 | 471 | 117 |
| Community Groups | 16,000 | 165 | 25,000 | 1.366 | 226 | 111 |
| Organic Search | 14,000 | 195 | 20,000 | 1.284 | 250 | 80 |
| Creator Partners | 59,000 | 175 | 25,000 | 0.548 | 96 | 261 |
| Paid Social | 93,000 | 340 | 30,000 | 0.453 | 154 | 195 |
| **Channels** | 274,000 | 1,925 | **275,000** | | **2,419** | |

**Base case = 2,419 + waitlist promotion (88 x 0.70 = 62) + walk-ins (125, held flat) = 2,606**, about **Rs 106 per visitor** vs Rs 134 in 2025.

**Stretch case.** Bets are applied in sequence so overlapping levers are not double counted:

| Step | Calculation | +Visitors |
|---|---|---:|
| Squad passes | College (796 reg) and Ambassadors (628 reg) registrations x 1.25, times their show rates (0.856, 0.75) | +288 |
| Referral loop 2.0 | Referral registrations 689 x 1.5 x 0.786 show | +271 |
| Creators pay-per-scan | Rs 25,000 / Rs 150 = 167 visitors vs 96 | +71 |
| Warm-lead recovery | 700 x 15% = 105 registrations x 0.75 avg show | +79 |
| Show-Up Engine | every channel's no-show cut 30%: show_new = 1 - (1 - show) x 0.7, on 4,154 registrations | +308 |
| **Stretch total** | 2,606 + 1,017 = | **3,622** (4,154 registrations) |

**Sensitivity to b** (the input the data cannot pin down):

| b | 0.5 | 0.6 | **0.7** | 0.85 | 1.0 |
|---|---:|---:|---:|---:|---:|
| Base | 2,404 | 2,498 | **2,606** | 2,792 | 3,011 |
| Stretch | 3,310 | 3,457 | **3,622** | 3,903 | 4,228 |

Even with harsh diminishing returns (b=0.5) the base case beats 2025's revised goal of 2,200. The stretch target stays below the 4,432 capacity ceiling. Above ~4,400 the constraint becomes the venue, not marketing.

## 5. Where to place bets: five ideas, ranked

**Prioritization framework: Evidence-weighted Visitors per Rs 1k (EVR).**

EVR = (incremental verified visitors x confidence) / incremental cash in Rs thousands

Confidence is 0.8 when the bet scales a 2025 channel that already worked, 0.7 when it is backed by an external benchmark, 0.6 when it is a contract or behaviour assumption, and 0.5 when it is a pure assumption. Two gates must also pass:
- first signal within 14 days
- reversible within one week

| Rank | Bet | Concept and why it works | +Visitors | Incr. cash | Conf. | EVR | Timeline |
|---|---|---|---:|---:|---:|---:|---|
| 1 | **Show-Up Engine** | Intent-scored WhatsApp reminders (brochure/question signals), T-7 "still coming?" reconfirm, auto-promote the waitlist on every cancellation, and a Rs 99 refundable show-up credit returned as a food coupon at the gate. 875 of 2,800 registrants never came. | 370 (308 + 62 waitlist) | 15k | 0.7 | **17.3** | Build weeks -12 to -10; runs to event |
| 2 | **Referral loop 2.0** | Give-get (both get priority entry and a food credit) plus a Day-2 bring-a-friend pass for Day-1 attendees. Referrals had the lowest cost per visitor (Rs 69) and compounded late. | 537 (266 realloc + 271 loop) | 31k | 0.7 | **12.1** | Live from first registration |
| 3 | **Squad passes via college clubs and ambassadors** | Clubs register squads of 4+ with one organiser and a squad leaderboard. Groups come together: College Partnerships 85.6% show at Rs 81. Start in week -12 because partnerships compound. | 665 (377 realloc + 288 squad) | 52k | 0.8 | **10.2** | Weeks -12 to -2 |
| 4 | **Creators paid per verified scan** | Unique QR per creator; fee only for admitted + verified check-ins. This turns the worst channel (Rs 337) into a fixed Rs 150 CPA, and the risk moves to the creator. | 71 (vs flat fee at same spend) | 0 (25k re-contracted) | 0.6 | 4.0 (on 25k) | Contracts weeks -10 to -8 |
| 5 | **Warm-lead recovery** | Paid Social cut to retargeting identified-but-unregistered leads, plus a 1-hour form-abandon nudge. 275 abandoned forms in 2025. | 79 | 30k (reused) | 0.5 | 1.3 | Weeks -8 to -1 |

**Double down:** bets 1-3. They bring about +1,570 visitors for Rs 98k of incremental cash. Bets 4-5 plus extra Organic and Community spend (+266) offset the funding cuts below (-265).

**Test small:** bet 4. Pilot with 3-5 creators; abandon if fewer than 3 of 8 sign.

**Cap or kill:** bet 5 stays only while it clears its threshold (section 6).

**Funding:**
- **Paid Social prospecting** drops from Rs 93k to Rs 30k (-186 visitors at 2025 efficiency).
- **Creator flat fees** drop from Rs 59k to Rs 25k (-79).
- Organic and Community get +Rs 15k (+116).

Net: 2,050 -> 3,622.

**Rejected:**
- **Scaling paid social prospecting.** Rs 274 per visitor, 50% show, 117 opt-outs, and visible fatigue: identified people per Rs 1k fell ~64% over the campaign.
- **More nurture email.** +0.3pp difference in show rate, and 0 registrations from 700 emailed leads.
- **A celebrity headliner.** It would consume most of a Rs 3L budget, its impact cannot be attributed, and the plan is already capacity-bound near 4.4k.
- **City-wide outdoor ads (OOH).** Not measurable at the person level with this stack.

**Dependencies and risks:**
- Bets 1 and 2 share the WhatsApp opt-in base, so they share the opt-out guardrail.
- Bet 3 depends on club organiser bandwidth: Meera Iyer owned both C01 and C04 in 2025, so add a second partnerships owner.
- The Show-Up Engine raises show rate, which raises capacity risk. The confirmation throttle in section 6 handles that.

## 6. How we will know it is working: leading indicators and thresholds

The show rate is only observed at the gate, after it is too late. So each bet has a leading indicator measured weekly, and the Show-Up Engine runs with a **20% randomised holdout**. 2025 had no holdouts, so no lift could be proven.

| Bet | Critical variable / biggest risk | Leading signal | Scale if | Change if | Stop if | Action on change |
|---|---|---|---|---|---|---|
| Show-Up Engine | Reminders annoy, so opt-outs rise; credit uptake is low | T-7 reconfirm rate, treated vs holdout; credit uptake; opt-out rate | reconfirm gap >= 8pp and opt-out < 3% | gap 3-8pp | gap < 3pp or opt-out > 5% | Change timing/copy; drop the credit and keep only waitlist promotion |
| Referral loop | Rewards not compelling | k = invited registrations per registrant (7-day window) | k >= 0.25 by week 2 of loop | 0.10-0.25 | < 0.10 after 2 weeks | Raise give-get value; swap reward for priority entry |
| Squad passes | Club organiser bandwidth | Squads per pilot college in 14 days; average squad size; cost per registration | >= 60% of pilot colleges reach 3+ squads of 4+ | 30-60% | < 30% | Add colleges in batches of 20; replace weak clubs |
| Creators per scan | Creators refuse CPA | Contract sign rate; scans per QR in first 10 days | >= 3 of 8 sign and cost per visitor <= Rs 150 | cost per visitor Rs 150-200 | < 3 sign or cost per visitor > Rs 200 | Hybrid: small fixed fee + per-scan |
| Warm-lead recovery | Retargeting audience too small | Lead to registration in 72h; cost per recovered registration | >= 10% and <= Rs 100 | 5-10% | < 5% after Rs 10k | Move remaining budget to Referrals |

**Portfolio guardrails:**
- Rule-based scale/keep/change/stop calls use portfolio-relative cost: <= 0.8x scale; 0.8-1.3x keep; >= 1.3x change; >= 2.0x stop/cap. A show rate more than 10pp below the portfolio, or opt-outs above 2x the portfolio, also forces "change".
- Spend pace stays at or below 105% of plan.
- Confirmations x predicted show stays at or below 90% of capacity; above that, registrations close and new sign-ups go to the waitlist.

**Before the event**, cost per registration is the decision metric. It is paired with the intent mix (share of registrants with a brochure or question signal), because 2025 shows registration CAC alone misled the team.

**Operating rhythm:** a 30-minute Monday review. Open the dashboard as of the previous Sunday, read the alerts, ask the AI analyst for a brief, then confirm decisions and tasks so they are logged.

## 7. The product (Part 2)

### 7.1 What it does
| Brief requirement | Where in the app |
|---|---|
| Measure: full funnel, campaign KPIs, targets vs actuals, conversion, budgets, projections | **Overview** (KPIs vs goal and linear pace, funnel, cumulative registrations vs pace, weekly cost per registration); **Campaigns** (per-campaign funnel, planned vs spent budget) |
| Diagnose | **Diagnose** (spend share vs visitor share, stage conversion with the worst value flagged, funnel leaks, engagement-vs-attendance signals) and a campaign weekly drill-down (fatigue check) |
| Support decisions | Scale/keep/change/stop calls with the rule and the numbers; the **2026 Plan** scenario model with sensitivity |
| Manage execution | **Tasks & Decisions** board (create/edit/move/delete, owner, due date, priority, rationale, campaign link, overdue flag) and a decision log that also sets campaign status. **Data** page edits source data (daily marketing rows, target versions), keeps a change log, and resets to the original dataset. Every analytic recomputes from the database on each request |
| AI Growth Analyst | Side panel on every page, answering about the selected as-of date (section 8) |
| Time travel | A global **as-of date** with presets (Launch +4w, Re-plan day, Final 10 days, Day 1 close, Post-event). Pre-event dates show projections labelled as assumptions, never later outcomes |

**Insight-to-action:**
1. An alert or a campaign call appears, or the AI analyst finds an issue.
2. One click creates a task, or the analyst proposes a task or a decision.
3. The user confirms it.
4. The task appears on the board and the decision appears in the log, which updates the campaign's status.
5. The analyst can then be asked about open tasks.

### 7.2 Architecture
- **Next.js 15** (App Router, TypeScript) on **Vercel**.
- **Postgres on Supabase** in production. **Embedded PGlite** locally, running the same SQL, so the app runs with zero setup.
- `lib/metrics.ts` is the single deterministic metrics layer. The dashboard, the plan model and the copilot tools all call it.
- `lib/seed.ts` bulk-loads the de-duplicated source data (about 30k rows in under 1 second) with `json_populate_recordset`.
- `lib/copilot/` holds the Gemini function-calling loop over REST, plus the tool layer.

## 8. AI Growth Analyst design
- **Grounding.** The model never computes or recalls numbers. It chooses among 13 tools:
  - overview
  - campaign metrics
  - diagnosis
  - trend
  - engagement vs attendance
  - plan model (with overrides)
  - tasks
  - campaign settings
  - data coverage
  - read-only SQL
  - calculator
  - propose task
  - propose campaign change
- **Reliable calculations.** A `calculate` tool does exact arithmetic. The prompt forbids mental math.
- **Unfamiliar questions.** `query_data` runs one SELECT inside a **read-only transaction** with a statement timeout and a 200-row cap. Write keywords and multiple statements are rejected; this is tested.
- **Honesty about gaps.** `get_data_coverage` lists what the data cannot answer: demographics, college names, revenue, per-creator costs, venue capacity, causal lift, and anything about 2026. Every answer labels its claims as Evidence, Assumption or Unknown.
- **No leakage.** Every tool takes the dashboard's as-of date. Attendance-based tools refuse to answer before 12 Apr 2025.
- **Execution with confirmation.** `propose_task` and `propose_campaign_change` only create a proposal card (Confirm / Edit first / Dismiss). Nothing is written until the user clicks Confirm. A system note then tells the model what really happened, so it never claims a write that did not occur.
- **Follow-ups.** The conversation history (16 turns) is sent with each request.
- **Transparency.** Every answer shows the tool calls, their arguments, the as-of date and the model used.
- **Model.** The Gemini Flash family via Google AI Studio's free tier. The newest available Flash model is picked automatically, or set with `GEMINI_MODEL`.

**Demo workflow** (one complete loop):
1. Set the as-of date to *Re-plan day*.
2. Ask "Were we on track for the visitor goal on 15 March?"
3. Follow up with "Which campaign should we fix first?"
4. Then ask "Create a task for the owner".
5. Confirm the proposal; it appears on the Tasks board.
6. Ask "What was the attendance of female students?"; the analyst says the data has no gender field.
7. On the Data page, change Paid Social spend and ask again; the answer changes.

## 9. Testing
| Test | Result |
|---|---|
| Golden numbers: app SQL layer vs independent Python engine, 8 snapshot dates x (totals + 7 campaigns x 10 metrics) | **608 / 608 pass** (`npm run test:metrics`) |
| Model parity: `lib/plan.ts` vs `scripts/model.py` | identical (2,606 / 3,622; same sensitivity) |
| API round trip: edit spend, then cost per visitor changes (Paid Social Rs 274 to Rs 429 after +Rs 50k); add target version (applies from its effective date only); create task/decision; status sync; reset (0.4 s) | pass |
| Copilot tool guardrails: DELETE / multi-statement SQL / code injection in calculator rejected; pre-event attendance refused | pass |
| Copilot evaluation, 30 cases (facts, time travel, diagnosis, unanswerable questions, calculations, plan, execution, follow-ups, changed data) | _results added after the live run: `scripts/eval.ts`, `eval-results.json`_ |

## 10. Setup
**Local (no accounts needed):**
```bash
npm install
npm run dev            # http://localhost:3000, embedded Postgres in ./.pglite, auto-seeded
npm run test:metrics   # golden-number check
GEMINI_API_KEY=... npm run dev   # to enable the AI analyst
```

**Deploy (Vercel + Supabase):**
1. Create a Supabase project. Copy the *Transaction pooler* connection string (port 6543).
2. Import this repo in Vercel. Set the env vars `DATABASE_URL`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` and `ADMIN_TOKEN`.
3. Deploy. On the first request the app creates its tables and loads the original dataset. Use **Data, then Reset to original dataset** at any time.

## 11. Tools used
- **Claude (Anthropic)**: data analysis, modelling, code, copy; used throughout as the build partner.
- **Next.js, React, Recharts, postgres.js, PGlite, TypeScript**: all open source.
- **Supabase** (free plan) and **Vercel** (Hobby plan).
- **Google AI Studio / Gemini API** (free tier).
- **Chart palette**: a validated colourblind-safe categorical palette, checked with a palette validator script. Every chart also has labels or a table.
- **Reused vs written:** no templates were used. All code was written for this project. The data definitions follow the dataset's own Read me. All numbers were verified against the independent Python engine.

## 12. Known limitations
- The dataset is synthetic and has **no holdouts**, so every channel or email effect is observational. Spend elasticity cannot be identified from 2025, which is why b is an explicit assumption with a sensitivity table.
- 2026 numbers are model outputs. The squad uplift, referral multiplier, creator CPA acceptance and no-show reduction are assumptions, and the section 6 tests exist to confirm or kill each of them.
- Walk-ins (125) are held flat and unattributed. Venue capacity is assumed.
- Per-campaign budgets are app inputs; the source only has a total budget.
- There is no authentication, by design for a demo. The reset endpoint needs the word RESET, or an `ADMIN_TOKEN` if one is set.
- The free-tier Gemini quota can rate-limit. The analyst then says so, and every dashboard keeps working.

## 13. Sources
- RISA Labs assignment brief and the CampusFest 2025 attendee dataset (Read me, Field guide)
- AISHE 2023-24 via Free Press Journal: district college counts (Bengaluru Urban 1,148)
- AISHE 2023-24 via Deccan Herald: Karnataka average enrolment of 433 per college
- Asianet Newsable (2019): 6.6 lakh college students in Bengaluru
- PheedLoop Event Data Lab Report #05: no-show rates, free vs paid events
- Inkl / The Hindu (Mount Carmel Cul-Ah footfall), SME Street (IIIT-B Synergy), Education21 (ABBS Regalia 2026)
