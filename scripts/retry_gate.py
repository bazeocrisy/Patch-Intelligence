"""Decide whether a scheduled retry must recollect today's Eastern briefing."""
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import os

ET = ZoneInfo("America/New_York")
PRIMARY_CRON = "37 6 * * *"


def needs_refresh(snapshot, event_kind, event_schedule, now, required_source_ids=None):
    if event_kind != "schedule" or event_schedule == PRIMARY_CRON:
        return True
    try:
        today = now.astimezone(ET).date().isoformat()
        coverage = snapshot["coverage"]
        if required_source_ids is not None and {s["id"] for s in snapshot.get("sources", [])} != set(required_source_ids):
            return True
        return not (
            snapshot["date"] == today
            and coverage["total"] > 0
            and coverage["successful"] == coverage["total"]
            and coverage["failed"] == 0
        )
    except (KeyError, TypeError, ValueError):
        return True


def main():
    try:
        snapshot = json.loads(Path("docs/data/latest.json").read_text())
    except (OSError, ValueError):
        snapshot = {}
    try:
        from .collect import SOURCES
    except ImportError:
        from collect import SOURCES
    refresh = needs_refresh(snapshot, os.environ["EVENT_KIND"], os.environ.get("EVENT_SCHEDULE", ""),
                            datetime.now(ET), required_source_ids={s.id for s in SOURCES})
    with open(os.environ["GITHUB_OUTPUT"], "a") as f:
        f.write("refresh=" + str(refresh).lower() + "\n")


if __name__ == "__main__":
    main()
