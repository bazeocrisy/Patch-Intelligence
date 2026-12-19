# Patch Intelligence — Learning release audit (December 19, 2026)

## Scope
The existing enterprise dashboard and chronological Windows build matrix are retained. This release adds an independent personal learning workspace: a source-evidence lesson, side-by-side record comparison, 26 technical concepts with model-answer checks, eight cases with 20 scored questions, daily five-question and monthly ten-question open-book assessments, browser-local study notes, and a reviewed prompt for ChatGPT. Existing meeting briefs remain available for communication practice. Product dashboards add Windows lifecycle/build interpretation, Office channel progression, .NET runtime/SDK/Framework distinctions, and a deduplicated CVE research index.

## Evidence and safety
- A separate content reviewer reviewed 51 unique source references; Microsoft references resolved. The canonical CISA KEV catalog could not be independently retrieved during the review. External curriculum links have narrowly scoped official HTTPS allowlists and open separately; the collector evidence trust boundary is unchanged.
- Dated Windows and NET Framework examples are teaching references, not proof of device installation or universal applicability. Static lifecycle and manually verified Framework references carry their review date and are not part of the daily collector.
- Exercises distinguish actual source records from hypothetical devices, source dates from discovery dates, and evidence from conclusions. Severity is not confirmed exploitation; a higher build or later date is not a universal supersedence claim.
- Notebook, case results and scores are browser-local. The Ask AI feature creates a previewable prompt and does not call an API or transmit notebook contents. No tenant, job system or real device is connected.
- Independent reviewer found and verified fixes for stored assessment keys and official non-Microsoft teaching links. Applied monthly scenarios were added to align testing to the lessons.

## Release checks
- 49 offline tests (44 existing and five new asset/content gates) passed. Snapshot validator: 16 sources, 296 records; baseline, not overnight changes. Snapshot integrity audit: 23/23. AI artifact validation passed.
- Existing browser regression: 136/136 (79 core, 48 additional, nine archive). Independent learning acceptance: 190 distinct browser assertions passed (94 study-flow checks including all cases and assessments; 96 comparison/product/viewport/dark-mode/degraded/archived-data checks). The first acceptance attempts hit test-harness exact-label locator failures; selectors were corrected and the affected tests passed. Root Chromium desktop and 390px mobile viewport visual/smoke checks confirmed comparison and assessment rendering without horizontal body overflow or page errors.
- No physical mobile device or comprehensive assistive technology audit performed.

## Automation and limits
The existing 7:00 AM Eastern target is retained. GitHub collection is scheduled at 6:37 AM with conditional 6:53 AM and 7:07 AM retries; GitHub Actions may be delayed. The independent ChatGPT AI briefing task was confirmed active for 7:00 AM ET December 20, 2026; the first unattended execution remains to be observed. No workflow, collector, validators, data snapshots, or Update Academy files are changed by this release.

Future data coverage: comprehensive .NET Framework KB package history and Office LTSC/retail builds and fixed issues, per-CVE remediation and exploitation/KEV revision history, and multi-month historical comparisons. Coverage gaps remain visibly labeled; no employer integration or purchases are required.
