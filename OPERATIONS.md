# Patch Intelligence — operating guide

## No paid infrastructure
Public GitHub repository, GitHub Pages, and standard GitHub-hosted runners; no domain purchased, no paid API, no Microsoft tenant access. The workflow collects only official publicly available Microsoft information. Scheduled AI briefing is separate from the core evidence collector and optional. It may be subject to the user's existing ChatGPT task limits and connected GitHub permissions; a successful task run and attributable citations must be verified before calling AI enrichment active.

## Installation
1. Use an independent public repository, default branch `main`.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions** (not Deploy from a branch).
3. Ensure GitHub Actions is enabled. The refresh job asks for `contents: write`; the artifact build reads contents only; deployment has the minimum Pages and OIDC permissions. Do not create a PAT or store Microsoft credentials.
4. Open Actions → **Refresh and publish Patch Intelligence** → Run workflow → main. Confirm the refresh, build, and deploy jobs succeed.
5. Open GitHub Pages URL and verify the source coverage status and last successful collection independently. Inspect `docs/data/latest.json` in GitHub if necessary.

GitHub official documentation explains why explicit artifact deployment is necessary: workflow commits made with the built-in `GITHUB_TOKEN` do not cause a branch-source Pages build. The workflow intentionally deploys the artifact itself, and a normal push to main publishes current files (including a separate AI brief) without recollecting sources.

## Daily operation
- Primary collection starts at **06:37 America/New_York**, every day. Timezone-aware cron handles Eastern daylight-saving time. A planned 06:53 and 07:07 check retries only if the current Eastern date is absent or one or more configured sources still failed or the configured source registry changed. Manual dispatch intentionally collects again.
- The goal is to make data available by **07:00 Eastern**; GitHub Actions is a best-effort scheduler and may delay/drop scheduled events, not an exact-time SLA. The UI displays actual generation time, last successful source retrieval, and incomplete coverage. A successful run on stale cached data is not reported as a successful source retrieval.
- On routine refresh, only generated `docs/data/latest.json`, `docs/data/index.json`, and `docs/data/archive/` are staged. Do not overwrite content scripts or the optional `docs/data/ai.json`.
- Input sources are not treated as instructions. AI content should cite only already-collected record IDs, remain distinct from confirmed evidence, and match the exact snapshot timestamp. On missing, stale, or invalid AI, the website uses its ordinary evidence-based briefing rather than presenting stale AI as today's.
- A partial or total source outage should still publish an explicit degraded collection and retain previous good evidence. A validation failure, failed write or merge conflict must stop deployment; the previously served dashboard remains visible and will indicate that it has not been updated. Inspect Actions logs and rerun manually.
- Check Actions periodically. GitHub can disable scheduled workflows in a public repository after 60 days with no repository activity; regular daily data commits should normally keep the repository active, but future workflow/hosting policy changes should be reviewed.

## Audit and maintenance
Run `python -m unittest discover -s tests -v`, `python scripts/validate_site.py`, and `node --check docs/app.js` locally from the repository root. The workflow runs the same checks before deployment. Actual Microsoft endpoints need continued monitoring; an HTML schema change is an error/degraded source, not a declaration of no new patches. Page titles, KBs and record statuses are attributed to the source; absent information does not imply resolved, secure, installed, or applicable to a particular fleet. Monitor archive size over time and plan compression/retention before repository size affects GitHub Pages. Save source changes via review.

## Official references
- GitHub timezone and schedule syntax: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule
- GitHub scheduled workflow limitations: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
- GitHub Pages publishing source / token-trigger caveat: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Artifact deployment and permissions: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- Free standard runners in public repositories: https://docs.github.com/en/billing/concepts/product-billing/github-actions

## Expanded collection coverage
The daily registry contains 24 independent checks. Office 2021/2024 histories are collected from official Microsoft Learn edition tables, and three Microsoft 365 Apps channel release-note checks retain specific published fixes (recent 100 days). .NET Framework Catalog searches for 24H2/25H2/26H2 cover recent packages (125-day window), grouped by exact KB and OS version with architecture-specific links. Support KB and Learn fallback enrichment are bounded and distinguish release dates from Catalog modification dates. Prior verified detail is retained explicitly if current enrichment cannot be confirmed. MSRC collection reuses current/previous-month CVRF payloads; the expanded detail selection caps at 96 rows per run, while scoped CVE indexes stay searchable. A changed schema that cannot be safely interpreted fails the source check. Initial new-source backfill and the first expanded MSRC detail selection are baseline observations, not overnight releases.

The December 19 live expanded snapshot was approximately 1 MB; retaining a fresh full snapshot daily will grow storage. Monitor GitHub Pages size and plan a reviewed retention/compression policy before the hosting limit; do not silently delete existing archives.
