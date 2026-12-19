# Independent Microsoft-source audit

**Audit date:** December 19, 2026. **Scope:** public Microsoft source fidelity, initial live collector snapshot, Windows monthly and hotpatch coverage, Office issue evidence, scoped December MSRC index.

## Results

- The initial live snapshot returned **16/16 successful source collections**; not fixture or invented data.
- Independently queried official Microsoft Learn, Microsoft Support, MSRC and Defender URLs. The outdated Intune path `/en-us/intune/fundamentals/whats-new` returned 404; working canonical source `https://learn.microsoft.com/en-us/intune/whats-new/` was adopted.
- `python scripts/audit_microsoft_sources.py` returned **32/32 checks passed**.
- Supplemental hotpatch parser passed four unit tests, then parsed 17 distinct records from the live official Microsoft Support history. Windows Server's similarly numbered builds and duplicate navigation links were excluded.
- All December scoped Windows CVE IDs from the independently fetched CVRF document are present in the published groups or individual records: 24H2 and 25H2 each 63 Critical/687 Important, 26H2 63 Critical/672 Important. The front end exposes an individual official advisory link for every grouped ID. Counts are product-specific, not unique across all versions.
- MSRC's distinct remediation paths retain the KB, fixed build and applicable restart field. For CVE-2026-126507, the Windows records distinguish KB5135659 hotpatch (restart No) and KB5135566 standard security (restart Yes). An Office FixedBuild value that is a URL rather than a version was flagged for correction.
- Verified .NET CVE-2026-133284 is Linux-only in the live CVRF product tree, so exclusion from this Windows-oriented CVE scope is intentional and not a missing Windows finding.

## Verified December release-path evidence

| Date | Servicing path | KB | Build revision (combined with 26100, 26200, 26300) |
|---|---|---|---|
| Dec 8 | Standard security | KB5135566 | .10248 |
| Dec 10 | Standard out-of-band | KB5143579 | .10251 |
| Dec 11 | Standard out-of-band | KB5143899 | .10253 |
| Dec 8 | Hotpatch | KB5135659 | .10185 |
| Dec 8 | Standalone Windows PowerShell security | KB5141820 | .10185 |
| Dec 10 | Hotpatch out-of-band | KB5143587 | .10187 |
| Dec 11 | Hotpatch out-of-band | KB5143900 | .10188 |
| Dec 14 | Hotpatch out-of-band | KB5144098 | .10191 |

The individual Microsoft KB for KB5141820 explicitly says that eligible hotpatch devices must first have the December 2026 hotpatch installed and that a restart is conditional on affected PowerShell files in use. The identical .10185 build number is not evidence that the standalone component package is installed. The release-history indexes are not sufficient to infer package precedence or restart for all new articles; follow each linked KB.

All three Windows release-health pages reported the December installation failure (0x800f081f) as **Mitigated**, not Resolved, with December 18 update; the Bluetooth hands-free issue was **Resolved** by KB5143899. The audit verified both distinctions. The Office release-history page lists the December 15 build 20625.20232; classic Outlook's index lists the December sensitivity-label PDF issue as Fixed.

## Limits

- Public Office known-issue indexes for Outlook, Word, Excel, PowerPoint and installation/activation are monitored; these do not include every Microsoft Support notice. For example, a separate Office repeated sign-in prompt notice dated December 18 was verified on its direct support page but not found in the monitored Outlook index. Tenant-specific incident/service-health data is out of scope. Generic Office index entries may lack a date; a precise date must not be inferred.
- Current and prior calendar month MSRC documents are monitored, not every historical advisory. Detailed individual CVE records are a limited supplemental subset; the product/severity indexes retain the full scoped set from those selected documents.
- .NET metadata is a runtime release source rather than a full standalone .NET blog or Windows servicing history source. MSRC and source KB links provide security context.
- These tests validate public source collection and snapshot rendering evidence, not endpoint installation, tenant policy, public notice completeness, or future scheduling success.
- The first observation is a baseline; a change marker means newly collected relative to prior observations, not necessarily newly released overnight.

## Principal primary sources

- https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information
- https://support.microsoft.com/en-us/servicing/os/hotpatch/windows-11/2026/release-notes-for-hotpatch-updates-on-windows-11-enterprise-version-26h2
- https://support.microsoft.com/en-us/servicing/os/hotpatch/windows-11/2026/kb5141820-windows-11-24h2-25h2-26h2-standalone-cbs-hotpatch
- https://learn.microsoft.com/en-us/windows/release-health/status-windows-11-24h2
- https://learn.microsoft.com/en-us/windows/release-health/status-windows-11-25h2
- https://learn.microsoft.com/en-us/windows/release-health/status-windows-11-26h2
- https://api.msrc.microsoft.com/cvrf/v3.0/cvrf/2026-Dec
- https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date
- https://support.microsoft.com/en-us/support/known-issues/fixes-or-workarounds-for-recent-issues-in-classic-outlook-for-windows
- https://support.microsoft.com/en-us/support/known-issues/users-may-be-prompted-to-sign-in-each-time-microsoft-office-apps-are-restarted
