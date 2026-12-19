# AI briefing contract

The factual collector is independent of AI. Analysis never creates, modifies, deletes or reclassifies Microsoft source records. The optional analyst only generates `docs/data/ai.json` for one exact snapshot.

```json
{
  "schema_version": 1,
  "generated_at": "2026-12-19T12:00:00Z",
  "snapshot_generated_at": "exact timestamp from latest.json",
  "status": "ok",
  "summary": "Original, concise interpretation of the source evidence.",
  "bullets": [{"text":"A specific finding and what to investigate.", "record_ids":["actual record ID"]}],
  "caveats": ["The first snapshot is an initial baseline, not overnight changes."]
}
```

The example is schema documentation, not live data. Use `partial` if any source failed. Each bullet must cite existing record IDs. Never invent a KB, OS build, CVE, version, fix, reboot claim, or affected edition. Read the Microsoft source link when an implication is not explicit; do not include any unsupported inference. Distinguish release date from observed change date and issue status from tenant-specific impact. A source marked failed means unknown, not all-clear. Cite older evidence as historical with its date.

The scheduled analyst uses existing ChatGPT task capabilities if available. It may take time to execute and is not guaranteed to have access to the GitHub connector; if unavailable, the public-site collector continues independently and the site labels AI commentary missing/stale. No paid API credentials are configured. The authorized scope for the analyst is only the independent repository's `docs/data/ai.json`; no changes to the Academy, the workflow, Microsoft tenants or other repositories.

Validate commentary with `python scripts/validate_brief.py`. The publication workflow omits invalid/stale optional commentary and publishes the factual feed. Validation checks timestamps, coverage, structure and ID references; it cannot independently prove every natural-language claim. The reader should consult the source for operational decisions.

## Expanded source coverage
Read the entire source registry rather than assuming a fixed denominator. A source's `initial_collection_date` (or MSRC `detail_initial_collection_date`) marks discovery/import of historic records, not newly published patches. The current and previous months are the MSRC collection scope; up to 96 prioritized individual product/advisory details are selected per run while searchable product/severity indexes retain all scoped IDs. Explicitly distinguish observed exploitation, public disclosure, exploitability and severity; missing fields are unknown. Office 2021/2024 retail/LTSC history, channel-specific fixed issues, and Windows .NET Framework Catalog records are separate products/evidence types. Never use matching Office builds to claim identical fixes or support status across editions. Framework `catalog_last_updated` is not a release date; check matched Support/Learn source. `prior_verified_detail` is historical evidence, not a current Support verification. Avoid implying full coverage or using unavailable fields to infer restart, applicability, or severity.
