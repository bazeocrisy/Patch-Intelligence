# Patch Intelligence — WCAG 2.2 AA remediation evidence
Candidate revision: 2026-12-19 (ET). This is a scoped accessibility engineering audit, not a declaration of conformance.

## Result
- 32 baseline route scans (8 routes × light/dark × 1440×900 and 320×800 CSS px): 34 repeated node-violation observations; unique failures included brand label-in-name and advanced selected tab contrast (1.81:1).
- 32 baseline dynamic desktop scans: 35 node-violation observations, including transient active-tab contrast when toggling.
- 32 post-fix route scans: **0 axe WCAG-tagged violations**.
- 32 post-fix dynamic desktop scans, including dialog, open update disclosure, four product dashboards, seven Learning Center tabs (case and assessment feedback), three Advanced Research tabs: **0 violations**.
- 32 post-fix dynamic 320px scans, same states: **0 violations**; document width equals viewport in all post-fix scans. Data tables remain horizontally scrollable within labelled focusable regions.
- 6 final targeted scans after adding footer and resolving ambiguous ARIA names: **0 violations**, aria-prohibited-attr review flags removed. Color contrast review flags remain on decorative glyphs and the hero's pseudo-element background, which axe cannot evaluate automatically.
- Keyboard regression: 30/30 checks. Includes skip link, route heading focus, search/reset, sort, open disclosure, pagination focus, modal open/Escape focus restoration, Learning Center tab focus, notebook save/delete/confirmation, case score/retry, product tab focus, mobile menu, eight routes at 320px with overridden 1.5 line height, .12em letter spacing, .16em word spacing and 2em paragraph spacing. No uncaught page errors.
- Current snapshot data regression: 5/5 checks. Local fixture is the actual current GitHub December 19 baseline of 800 records and 24 sources; AI artifact matches snapshot; data retained on refresh; archived baseline and return to latest work; no page errors.

## Remediation
- Correct accessible brand name; stable pressed dark-mode toggle; descriptive product count and snapshot button labels; named stats group and meaningful full timeline dates.
- Table captions, row header semantics, existing sort direction exposed; preserve accessible scrolling for wide evidence tables, remove sticky row label at narrow widths to avoid obscuring focus.
- Keyboard focus advances to destination headings, first newly revealed records, cleared filters, notebook status, and case grading/retry. Product lookup focus retained.
- Strengthened input/control borders, focus indicators and forced-colors support; target minimums and mobile reflow adjustments; stable pressed advanced tab contrast in light and dark modes.
- Contrast calculations: control border vs paper 4.16:1 (light), 6.02:1 (dark); focus ring vs paper 7.24:1 / 9.48:1; selected advanced tab 6.88:1; conservative hero overlay example eyebrow 4.93:1, paragraph 6.21:1, white 7.95:1. Decorative glyphs do not convey standalone information.
- Academy accessibility statement link added to footer.
- Seven front-end files in manifest.json. No change to collection workflow, schedule, official source definitions, data, scoring, local-storage format, or instructional content.

## Method and limits
Headless Chromium using Playwright and axe-core, WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA tags. Browser fixture loaded actual public assets and December 19 snapshot/AI/archive from source. Test scripts and JSON/console outputs retained in working directory. Manual DOM and keyboard inspection, viewport reflow and text-spacing simulation, calculated contrast complement automation. Actual NVDA/JAWS/VoiceOver/Narrator sessions, physical-device testing, full WCAG Evaluation Methodology conformance evaluation, future data states, print/PDF/UA, and every combination of every record, answer, filter, error or restore state were not verified. Final post-deployment smoke test belongs to release coordinator.
Standards: https://www.w3.org/TR/WCAG22/ ; https://www.w3.org/WAI/test-evaluate/conformance/wcag-em/
