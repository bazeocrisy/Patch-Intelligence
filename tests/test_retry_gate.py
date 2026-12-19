from datetime import datetime
import unittest
from scripts.retry_gate import needs_refresh


class RetryGateTests(unittest.TestCase):
    def test_primary_always_refreshes(self):
        self.assertTrue(needs_refresh(self.snap(), "schedule", "37 6 * * *", self.now()))

    def test_manual_always_refreshes(self):
        self.assertTrue(needs_refresh(self.snap(), "workflow_dispatch", "", self.now()))

    def test_complete_eastern_snapshot_skips_retry(self):
        self.assertFalse(needs_refresh(self.snap(), "schedule", "53 6 * * *", self.now()))

    def test_new_configured_sources_force_retry(self):
        snap = self.snap(); snap["sources"] = [{"id":"old"}]
        self.assertTrue(needs_refresh(snap, "schedule", "53 6 * * *", self.now(), {"old","new"}))
        self.assertFalse(needs_refresh(snap, "schedule", "53 6 * * *", self.now(), {"old"}))

    def test_partial_coverage_retries(self):
        snap = self.snap()
        snap["coverage"] = {"total": 15, "successful": 14, "failed": 1}
        self.assertTrue(needs_refresh(snap, "schedule", "7 7 * * *", self.now()))

    def test_malformed_snapshot_retries(self):
        self.assertTrue(needs_refresh({}, "schedule", "7 7 * * *", self.now()))

    def test_stale_day_retries(self):
        snap = self.snap()
        snap["date"] = "2026-12-18"
        self.assertTrue(needs_refresh(snap, "schedule", "7 7 * * *", self.now()))

    def test_eastern_day_differs_from_utc(self):
        # Date is Dec 19 UTC but still Dec 18 in Eastern.
        snap = self.snap()
        snap["date"] = "2026-12-18"
        self.assertFalse(needs_refresh(snap, "schedule", "7 7 * * *", datetime.fromisoformat("2026-12-19T02:00:00+00:00")))

    def test_daylight_saving_uses_eastern_day(self):
        snap = self.snap()
        snap["date"] = "2026-07-03"
        self.assertFalse(needs_refresh(snap, "schedule", "7 7 * * *", datetime.fromisoformat("2026-07-04T03:59:00+00:00")))

    def now(self):
        return datetime.fromisoformat("2026-12-19T12:07:00+00:00")

    def snap(self):
        return {"date": "2026-12-19", "coverage": {"total": 15, "successful": 15, "failed": 0}}
