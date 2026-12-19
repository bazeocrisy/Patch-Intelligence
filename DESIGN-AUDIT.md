# Patch Intelligence — dashboard redesign acceptance audit
Date: December 19, 2026 (Eastern). Scope: presentation and user interaction only.

## Delivered
- Editorial hero and responsive dashboard; early Windows standard / hotpatch / companion build comparison with Microsoft source details.
- Dynamic monthly release timeline (including archive month selection), grouped known issues, product-specific dashboards with original local WebP assets and verified Academy lesson routes.
- Collapsible source evidence, sortable/searchable paginated tables, print/save-PDF executive brief and persistent light/dark preferences.
- Retain factual status, source health, archive and exact AI snapshot alignment; no inferred restart, supersedence or tenant compliance.

## Independent pre-release reviews
- Functional reviewer: 79 core + 48 supplemental + 9 selected-month archive real Chromium checks, all passed on the revised design. Included filtering, sorting/pagination, details, export, archive, product routes, theme persistence, keyboard shortcuts/focus, missing/degraded/stale snapshots, malicious strings/URLs and print.
- Visual reviewer: 36 viewport/route combinations (320, 390, 768, 1024, 1280, 1440 CSS px × six routes); zero page-level horizontal overflow, runtime errors or broken images. Initial findings (image crops, tabs, sidebar clipping, timeline date spacing, row headers, position of comparison) corrected and rechecked. Two-page printable brief checked. Real physical phones not tested.
- Automation/provenance reviewer: 39 WebKit checks passed for baseline, stale/degraded, future timestamp, unsafe URL/title and mismatched AI evidence fixtures. 23 baseline static/data-integrity checks and 44 existing unit tests passed. Source collector, retry gate, validator and workflow byte-stable. 
- Implementation browser smoke: each product route populated; current December six path builds, three companion builds and all eight timeline KBs preserved; exact official links kept. Four local images are optimized 760×440 WebP (about 143 KiB total). Sampled light/dark text contrast met 4.5:1 (21 pairs), not formal accessibility certification.
- Root visual review: rendered desktop briefing/matrix, product tiles, .NET product page and mobile layout; confirmed revised image proportions and table-first hierarchy. Verified in-page shortcut focus.

Counts above are overlapping suites rather than unique test coverage.

## Release guardrails
Publish only changed UI files, local assets and this audit, not docs/data, workflow, collector, retry or AI briefing files. Existing public-source schedule and separate 7 AM Eastern AI task remain unchanged. GitHub Pages is deployed through the existing validated artifact pipeline. First unattended scheduled run has not yet occurred; exact-time publication is best effort. No purchases, tenant access or paid API keys. Detailed per-KB narrative/restart/eligibility may not be fully captured from source indices; expandable evidence and Microsoft links retain unknown values instead of guessing.

### Chronological comparison refinement — December 19, 2026
Replaced latest-per-path summary in both briefing and Windows product view with ascending release-date columns and three distinct servicing-path rows per Windows version. All captured releases remain visible (24 December records across four days in the tested snapshot); missing entries explicitly labeled. Verified in Chromium at 1440, 1024, 768 and 390 CSS px: Dec 8/10/11/14 ordering, 9 rows, all 24 records, exact Dec 8 standard/hotpatch/companion KBs and Dec 14 OOB, both views, expandable source evidence, zero page-level horizontal overflow and no runtime errors. All 44 offline tests and snapshot/AI validators passed. Workflow and data files excluded from UI-only publication.
