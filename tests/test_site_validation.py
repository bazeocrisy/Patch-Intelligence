import copy
import unittest
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from scripts.validate_site import official_url, validate_snapshot


class FactualValidationTests(unittest.TestCase):
    def setUp(self):
        self.sample = {
            "schema_version": 1, "generated_at": "2026-12-19T12:00:00+00:00",
            "date": "2026-12-19", "coverage": {"total": 1, "successful": 1, "failed": 0},
            "sources": [{"id": "sample", "status": "ok", "url": "https://learn.microsoft.com/example"}],
            "records": [{"id": "synthetic-fixture-only", "source_id": "sample", "title": "Synthetic test record",
                         "change": "new", "url": "https://support.microsoft.com/example"}],
            "changes": ["synthetic-fixture-only"],
        }

    def test_valid_snapshot(self):
        self.assertEqual(validate_snapshot(self.sample), (1, 1, 1))

    def test_degraded_snapshot_retains_old_records(self):
        self.sample["sources"][0]["status"] = "error"
        self.sample["coverage"] = {"total": 1, "successful": 0, "failed": 1}
        self.assertEqual(validate_snapshot(self.sample), (1, 1, 1))

    def test_bad_counts_rejected(self):
        self.sample["coverage"]["successful"] = 0
        with self.assertRaises(ValueError):
            validate_snapshot(self.sample)

    def test_unknown_changed_record_rejected(self):
        self.sample["changes"] = ["unknown"]
        with self.assertRaises(ValueError):
            validate_snapshot(self.sample)

    def test_duplicate_record_rejected(self):
        self.sample["records"].append(copy.deepcopy(self.sample["records"][0]))
        with self.assertRaises(ValueError):
            validate_snapshot(self.sample)

    def test_source_time_eastern_day_mismatch_rejected(self):
        self.sample["date"] = "2026-12-18"
        with self.assertRaises(ValueError):
            validate_snapshot(self.sample)

    def test_changed_record_missing_from_index_rejected(self):
        self.sample["changes"] = []
        with self.assertRaises(ValueError):
            validate_snapshot(self.sample)

    def run_archive_case(self, modify=None):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp)
            d = site / "data"
            (d / "archive").mkdir(parents=True)
            stamp = self.sample["generated_at"]
            day = self.sample["date"]
            archive = copy.deepcopy(self.sample)
            index = {"dates": [{"date": day, "path": f"archive/{day}.json",
                                "generated_at": stamp, "changes": 1}]}
            if modify:
                modify(index, archive)
            (d / "latest.json").write_text(json.dumps(self.sample))
            (d / "archive" / (day + ".json")).write_text(json.dumps(archive))
            (d / "index.json").write_text(json.dumps(index))
            script = Path(__file__).resolve().parents[1] / "scripts" / "validate_site.py"
            return subprocess.run([sys.executable, str(script), "--site", str(site)],
                                  capture_output=True, text=True)

    def test_archive_valid(self):
        self.assertEqual(self.run_archive_case().returncode, 0)

    def test_archive_path_traversal_rejected(self):
        result = self.run_archive_case(lambda index, _: index["dates"][0].update(path="../leak.json"))
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Archive path", result.stderr)

    def test_archive_latest_conflict_rejected(self):
        result = self.run_archive_case(lambda _, archive: archive["records"][0].update(title="Different"))
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Latest and current archive differ", result.stderr)

    def test_missing_index_date_rejected(self):
        result = self.run_archive_case(lambda index, _: index["dates"].clear())
        self.assertNotEqual(result.returncode, 0)

    def test_expanded_evidence_urls_are_validated(self):
        for key,value in [('release_note_url','https://evil.example/'),('support_url','https://evil.example/'),('catalog_packages',[{'url':'https://evil.example/'}]),('msrc_remediations',[{'build_reference':'javascript:alert(1)'}]),('prior_verified_detail',{'support_url':'https://evil.example/'}),('exploitation','fake')]:
            with self.subTest(key=key):
                snap=copy.deepcopy(self.sample);snap['records'][0][key]=value
                with self.assertRaises(ValueError):validate_snapshot(snap)
        self.sample['records'][0]['release_note_url']='https://learn.microsoft.com/en-us/dotnet/framework/release-notes/'
        self.assertEqual(validate_snapshot(self.sample),(1,1,1))

    def test_non_microsoft_urls_rejected(self):
        for url in ["http://learn.microsoft.com/x", "https://microsoft.com.evil.org", "https://microsoft.com@evil.org/",
                    "https://github.com/unknown-owner/repo", "https://learn.microsoft.com:8080/x", "https://[broken", "javascript:alert(1)"]:
            self.assertFalse(official_url(url), url)
        self.assertTrue(official_url("https://github.com/dotnet/core"))


if __name__ == "__main__":
    unittest.main()
