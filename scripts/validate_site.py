"""Independent factual snapshot validation before a Pages deployment."""
from datetime import date, datetime
from pathlib import Path
import argparse
import json
import sys
from urllib.parse import urlparse
from zoneinfo import ZoneInfo


def official_url(value):
    # Reject userinfo, non-HTTPS, and arbitrary domains. Allow first-party Microsoft
    # sites and the .NET team's public release repositories.
    if not isinstance(value, str):
        return False
    try:
        parsed = urlparse(value)
        host = parsed.hostname or ""
        if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port not in (None, 443):
            return False
    except ValueError:
        return False
    if host == "microsoft.com" or host.endswith(".microsoft.com"):
        return True
    if host in ("dotnet.microsoft.com", "aka.ms", "go.microsoft.com"):
        return True
    if host == "github.com":
        owner = parsed.path.lstrip("/").split("/", 1)[0].lower()
        return owner in ("microsoft", "dotnet", "microsoftdocs")
    return False


def require(condition, explanation):
    if not condition:
        raise ValueError(explanation)


def validate_snapshot(data):
    require(isinstance(data, dict), "Snapshot must be an object")
    require(data.get("schema_version") == 1, "Unsupported factual schema")
    try:
        dt = datetime.fromisoformat(data["generated_at"].replace("Z", "+00:00"))
        require(dt.tzinfo is not None, "generated_at must include a timezone")
        require(date.fromisoformat(data["date"]).isoformat() == data["date"], "Invalid date format")
        require(dt.astimezone(ZoneInfo("America/New_York")).date().isoformat() == data["date"],
                "Generated time does not match Eastern snapshot date")
    except (KeyError, AttributeError, TypeError, ValueError) as exc:
        raise ValueError("Invalid snapshot timestamps") from exc
    sources = data.get("sources")
    records = data.get("records")
    changes = data.get("changes")
    coverage = data.get("coverage")
    require(isinstance(sources, list) and len(sources) > 0, "Missing configured sources")
    require(isinstance(records, list), "Missing records list")
    require(isinstance(changes, list), "Missing changes list")
    require(isinstance(coverage, dict), "Missing source coverage")
    ids = set()
    successful = 0
    for source in sources:
        require(isinstance(source, dict), "Source is not an object")
        source_id = source.get("id")
        require(isinstance(source_id, str) and bool(source_id), "Missing source identifier")
        require(source_id not in ids, "Duplicate source identifier")
        ids.add(source_id)
        require(official_url(source.get("url")), f"{source_id}: source is not official HTTPS")
        require(source.get("status") in ("ok", "error"), f"{source_id}: unknown source status")
        successful += source["status"] == "ok"
    require(coverage.get("total") == len(sources), "Coverage total does not equal number of sources")
    require(coverage.get("successful") == successful, "Coverage success count disagrees with source status")
    require(coverage.get("failed") == len(sources) - successful, "Coverage failure count disagrees with source status")
    record_ids = set()
    changed_ids = set()
    for record in records:
        require(isinstance(record, dict), "Record is not an object")
        record_id = record.get("id")
        require(isinstance(record_id, str) and bool(record_id), "Missing record identifier")
        require(record_id not in record_ids, f"Duplicate record {record_id}")
        record_ids.add(record_id)
        require(record.get("source_id") in ids, f"{record_id}: missing source association")
        require(official_url(record.get("url")), f"{record_id}: record is not official HTTPS")
        require(isinstance(record.get("title"), str) and bool(record["title"].strip()), f"{record_id}: missing title")
        # Expanded feed evidence stays structurally scoped and uses official links.
        for field in ('catalog_packages', 'msrc_remediations', 'exploitation', 'cvss_scores', 'revision_history', 'affected_products'):
            if field in record:
                require(isinstance(record[field], list) and all(isinstance(x, dict) for x in record[field]), f'{record_id}: invalid {field}')
        for item in record.get('catalog_packages', []) + record.get('msrc_remediations', []):
            for field in ('url','build_reference'):
                if item.get(field):
                    require(official_url(item[field]), f'{record_id}: unsafe nested {field}')
        for field in ('support_url','release_note_url','release_notes_index'):
            if record.get(field):
                require(official_url(record[field]), f'{record_id}: unsafe {field}')
        if 'prior_verified_detail' in record:
            old=record['prior_verified_detail']
            require(isinstance(old,dict),f'{record_id}: invalid retained detail')
            for field in ('support_url','release_note_url'):
                if old.get(field):require(official_url(old[field]),f'{record_id}: unsafe retained {field}')
        require(record.get("change") in ("new", "revised", "unchanged"), f"{record_id}: unknown change label")
        if record["change"] != "unchanged":
            changed_ids.add(record_id)
    require(all(isinstance(r, str) and r in record_ids for r in changes), "Changes contains missing record IDs")
    require(len(set(changes)) == len(changes), "Duplicate changed record IDs")
    require(set(changes) == changed_ids, "Change index does not match record change labels")
    return len(sources), len(records), len(changes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, default=Path("docs"))
    args = parser.parse_args()
    try:
        data = json.loads((args.site / "data" / "latest.json").read_text())
        s, r, c = validate_snapshot(data)
        # Verify that all archived snapshots are readable, not that collection succeeded.
        # Keep degraded snapshots publishable and preserve their explicit status.
        index = json.loads((args.site / "data" / "index.json").read_text())
        require(isinstance(index, dict) and isinstance(index.get("dates"), list), "Invalid archive index")
        indexed = {}
        for entry in index["dates"]:
            day = entry.get("date")
            require(isinstance(day, str) and date.fromisoformat(day).isoformat() == day, "Invalid archive date")
            require(day not in indexed, "Duplicate archive index date")
            require(entry.get("path") == f"archive/{day}.json", "Archive path escapes expected directory")
            indexed[day] = entry
        archived = 0
        for path in sorted((args.site / "data" / "archive").glob("*.json")):
            try:
                snap = json.loads(path.read_text())
                validate_snapshot(snap)
                require(path.stem == snap.get("date") and path.stem in indexed, "Archive day/index mismatch")
                entry = indexed[path.stem]
                require(entry.get("generated_at") == snap.get("generated_at")
                        and entry.get("changes") == len(snap["changes"]), "Archive entry metadata mismatch")
                if path.stem == data["date"]:
                    require(snap == data, "Latest and current archive differ")
            except ValueError as exc:
                raise ValueError(f"{path.name}: {exc}") from exc
            archived += 1
        require(archived == len(indexed) and data["date"] in indexed, "Archive snapshot missing")
        print(f"Factual data validation passed: {s} sources, {r} records, {c} changes; {archived} archived snapshots.")
        return 0
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print(f"Factual data validation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
