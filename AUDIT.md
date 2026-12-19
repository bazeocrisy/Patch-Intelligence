# Patch Intelligence — release audit
**December 19, 2026** — pre-deployment release candidate.

## Independent reviews
- Collector engineer: 16/16 live Microsoft sources succeeded, 296 records, 13 collector tests; explicit baseline and no implied resolution on disappearance.
- Microsoft source auditor: 32/32 dated checks; all December Windows CVE IDs matched raw CVRF across 6 version/severity groups. Distinct standard, hotpatch, off-cycle and standalone builds corroborated using Learn and Microsoft Support. Corrected Intune URL and added hotpatch support history to avoid missing off-cycle packages. Normalized MSRC URL-valued FixedBuild into a separate reference field.
- Automation reviewer: independent second actual Microsoft HTTP collection, 16/16 successful, 296 records, 0 baseline changes; same-day retry retained one archive date, validated actual CLI retry gate; verified official action commit SHA pins, permissions, archive/deploy design and Eastern DST/late-run handling.
- Learner/UI reviewer: 23/23 source integrity and static checks. Browser walkthroughs on actual data and isolated synthetic failures verified product/KB/CVE search, known issue differentiation, monthly build matrix, source error state, stale/invalid AI suppression, missing snapshot, archive navigation, and desktop width. See USER-AUDIT.md.

## Release gates
- 44 Python unit tests passing; includes 13 collector, 4 hotpatch, 8 retry, 7 AI and 12 factual/archive tests.
- 32/32 fixed-date Microsoft evidence checks passing; 23/23 independent data and HTML integrity checks passing.
- Node syntax check and factual schema, archive consistency, AI snapshot/evidence ID validation passed.
- 16 successful source checks and 296 factual records in initial baseline, no claimed overnight changes.
- Initial AI brief generated from confirmed baseline records; interpretation separate from facts. No paid API/key, purchase, custom domain or government tenant access.

## Scope and operational limitations
Scheduled collection begins 06:37 America/New_York, with conditional 06:53 and 07:07 retries. A separate ChatGPT task is scheduled 07:00 Eastern and writes only an aligned AI file where connector and snapshot are available. Exact arrival by 07:00 is not guaranteed; the automated future task and real GitHub Actions deployment must be checked separately after publication. Failed sources retain prior evidence and show degraded status; AI failure cannot suppress factual release. Public issue indexes do not cover private tenant service health, nor every Microsoft notice. MSRC covers current and previous month documents; older revisions may be missed. Product/severity indexes include individual linked CVE IDs, with selected recent critical remediation details rather than an exhaustive per-CVE table. Full daily snapshots may require future retention planning. Desktop browser tested, mobile responsive CSS and contrast sampled, no independent physical phone test or complete accessibility certification. No update installs or device policy changes.

This audit describes pre-deployment observations, not a claim that a future scheduler execution has succeeded.
