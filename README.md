# Patch Intelligence

Independent daily enterprise endpoint update briefing, based on public Microsoft documentation. [Open the dashboard](https://bazeocrisy.github.io/Patch-Intelligence/).

This is a separate project from [Microsoft Update Academy](https://bazeocrisy.github.io/Microsoft-Update-Academy/). The Academy teaches the concepts; this project tracks new and revised release evidence across Windows 11 24H2/25H2/26H2, Office, .NET, Defender and Intune.

## Use
- **Daily briefing**: review captured source changes and coverage. The first successful snapshot is a baseline, not an overnight change report.
- **Update tracker / known issues**: filter by product, category, build, KB or search phrase; consult the linked Microsoft evidence before deployment decisions.
- **Monthly archive**: revisit dated snapshots; historical retention begins at initial collection.
- **Learning center / Advanced research**: compare captured release identities month-to-month and year-to-year, study the projected Patch Tuesday calendar and lifecycle milestones, and practice a technical briefing.
- **Product research**: Office retail/LTSC release tables and specific channel fixes, .NET Framework cumulative packages, and selected detailed MSRC advisories. History is limited to published/captured records; missing evidence is not zero releases.
- **Source health**: identify failures and prior successful observations. A missing or stale row is not evidence of no update.
- **AI interpretation**: optional, snapshot-specific commentary referencing existing records. It is not authoritative, and it cannot alter collected facts.

The morning target is 7:00 AM Eastern. No domain, paid API, or government tenant connection is required or configured. See [operating instructions](OPERATIONS.md) for scheduling, independent collection and publication, and recovery. This public website must never include private tenant evidence, endpoint logs, credentials or personal data.

## Local development
From the repository root:
```sh
python -m unittest discover -s tests -v
python scripts/collect.py
python scripts/validate_site.py
python -m http.server 8000 --directory docs
```
Then open http://localhost:8000/. Collector outputs are facts sourced from Microsoft; a failed retrieval is shown explicitly. No update installs, policy edits, tenant changes or device connections are performed.

Independent educational and informational project, not affiliated with or endorsed by Microsoft.
