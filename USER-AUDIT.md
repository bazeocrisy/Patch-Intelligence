# Independent dashboard acceptance audit

December 19, 2026 — pre-publication candidate. Scope: user experience, source provenance, and failure-state behavior. No tenant/device access, workflow modifications, purchases, or deployment by this reviewer.

## Browser smoke tests
Scenarios used isolated synthetic data with fictional identifiers solely to test behavior; those files are outside the repository and are not production source data. The real Microsoft snapshot was separately inspected.

| Acceptance test | Result |
|---|---|
| First snapshot labels observations as baseline rather than overnight releases | Pass |
| Missing snapshot shows no-data warning, not all clear | Pass |
| Partial collection and retained-source failure are visibly distinguished | Pass |
| Source health shows last check, last successful check, official URL, error | Pass |
| Product filter and KB/CVE free-text searches find the intended record | Pass |
| Known-issues view separates deployment issues from security advisories | Pass on actual data |
| Monthly archive lists dates; open prior snapshot then return to latest | Pass |
| December Windows servicing matrix lists the three OS versions, standard, hotpatch and OOB rows with KB/build and restart caveats | Pass on actual data |
| AI assistance displays linked record evidence when valid | Pass |
| AI artifact with unmatched record references and incorrect complete status is withheld (defect fixed and retested) | Pass |
| Missing scheduled briefing after 7 AM ET is clearly overdue (defect fixed and retested) | Pass |
| Malicious-looking record title rendered as literal text; non-HTTPS javascript link inactive | Pass |
| Desktop content contained within viewport | Pass: 1,348 CSS pixels document width in 1,363-pixel browser viewport |
| Source/record URLs restricted to official HTTPS destinations | Pass: all published evidence URLs allow-listed; not an individual HTTP-status test |
| Responsive CSS and navigation inspected; 15 principal text/background contrast pairs measured 5.75:1 or greater | Pass static checks; independent real-device viewport testing not performed |

## Real source snapshot
At audit time, the first snapshot held 296 records from 16 successful official-source collections (16/16, no error status). The user-facing dashboard displayed 66 known-issue records. These are retained source observations, not a count of active issues or failed endpoints. KB5135566 search yielded 19 retained entries including OS build variants 26100.10248, 26200.10248 and 26300.10248, plus source-reported issue/mitigation records. The December servicing matrix displayed 24 rows.

Independent static/data contract validator `python scripts/audit_snapshot.py`: 23/23 passed at initial collection, including unique source and record IDs, association integrity, official HTTPS source/evidence links, change index parity, source coverage arithmetic, observed timestamps, and date-matching archive.

## Residual limitations
- Real-device mobile accessibility and full WCAG conformance are not certified; the responsive CSS was inspected and contrast checks were sampled.
- Automation runtime timing and deployed workflow are verified separately by the release owner. GitHub scheduling is not a hard real-time guarantee.
- Source record counts are scoped to implemented collectors. A successful query does not prove all Microsoft notices are represented. MSRC records may be grouped by product/severity; individual advisory links remain the authority.
- AI assistance is interpretive; the factual record and source references remain separately authoritative. A matching, valid AI artifact is optional to the factual dashboard.
