# Advanced research release audit — December 19, 2026

## Independent review and release gate
- 94/94 offline Python tests passed.
- 339/339 existing UI regression assertions, 195/195 new browser assertions, and 18/18 final staged-site smoke assertions passed (552 browser assertions in total).
- 22/22 pipeline integration checks passed.
- Reviewed desktop and mobile Chromium viewports, including narrow 320px layouts. This is browser emulation, not a physical device or enterprise endpoint test.
- Live collection completed in about 35 seconds: 24/24 Microsoft sources succeeded; 800 retained records. Final snapshot and archive passed validation.
- Workflow schedule file unchanged; primary collection 6:37 AM ET, retries 6:53 and 7:07 AM, established AI briefing target 7 AM ET. The next unattended execution is not yet observed.
- No purchases, tenant access, real device changes, or Academy course changes.

## Data and interpretation
- Office: 385 edition-specific build observations across Office 2021 and 2024 retail and LTSC; 18 specific Microsoft 365 Apps fixed-issue observations across three channels (100-day window). Matching build numbers do not imply identical fixes, and historical rows do not imply current support.
- Framework: 13 KB records for Windows 24H2/25H2/26H2, 26 architecture-specific Catalog package links (125-day discovery window). Eleven verified Support pages, one Learn fallback, one Catalog-only record without a verified release date or restart requirement. Catalog modification dates are not treated as release dates. Previous verified detail is retained and labelled if enrichment subsequently fails.
- MSRC: December source replay yielded 999 unique CVEs and 2,916 scoped product/advisory candidates. 96 selected detailed records prioritize reported exploitation, disclosure, severity and product coverage; scoped indexes remain available. This is not an exhaustive individual-CVE feed or a live CISA KEV feed. Exploitation status and likelihood are separate.
- Newly onboarded sources are baselined, not misrepresented as overnight releases. Source failures preserve prior evidence with explicit freshness.
- Historic comparison uses only dated evidence and archive cutoffs. Missing coverage is not zero updates; year-over-year completeness grows with the archive. Undated Catalog-only records are excluded from date comparisons.
- Calendar dates are projected unless observed; Patch Tuesday releases can occur after the morning briefing. Lifecycle depends on exact product/edition.
- Conference exercises are self-assessed and downloadable; drafts are session-local, not AI-graded or a credential.
- Daily archives now start at approximately 1 MB/day; monitor growth and plan archival storage before hosting limits. No records removed for this release.
- AI briefing can be temporarily omitted as stale when the source dataset advances; the factual site remains available.

## Findings resolved before release
Added validation for nested Microsoft source URLs (including release notes and retained Framework detail). Preserved prior verified Framework evidence with an observation timestamp. Corrected source baseline and retry behavior when the configured registry expands. Verified exact servicing path separation, chronological comparisons, architecture-specific links and source failure behavior.

Independent reviewers approved the staged build; production verification is a separate post-deployment check.
