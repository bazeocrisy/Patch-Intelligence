"""Offline synthetic CVRF fixtures, not publication inputs."""
import copy
import unittest
from scripts.collect import parse_cvrf, product_group
from scripts.cve_details import enrich_msrc_records, select_msrc_details

URL = "https://api.msrc.microsoft.com/cvrf/v3.0/updates"


def fixture():
    return {
        "DocumentTracking": {"Identification": {"ID": {"Value": "2026-Dec"}}},
        "ProductTree": {"FullProductName": [
            {"ProductID": "x64", "Value": "Windows 11 Version 24H2 for x64-based Systems"},
            {"ProductID": "arm", "Value": "Windows 11 Version 24H2 for ARM64-based Systems"},
            {"ProductID": "next", "Value": "Windows 11 Version 25H2 for x64-based Systems"},
            {"ProductID": "other", "Value": "Unrelated Linux"},
        ]},
        "Vulnerability": [{
            "CVE": "CVE-2026-12345",
            "Title": {"Value": "Synthetic advisory"},
            "ProductStatuses": [{"ProductID": ["x64", "arm", "next", "other"], "Type": 3}],
            "Threats": [
                {"Type": 3, "ProductID": ["x64"], "Description": {"Value": "Critical"}},
                {"Type": 3, "ProductID": ["next"], "Description": {"Value": "Important"}},
                {"Type": 1, "Description": {"Value": "Publicly Disclosed:No;Exploited:Yes;Latest Software Release:Exploitation More Likely"}},
                {"Type": 1, "ProductID": ["arm"], "Description": {"Value": "Publicly Disclosed:Yes;Exploited:No"}},
                {"Type": 1, "ProductID": ["other"], "Description": {"Value": "Older Software Release:Exploitation Detected"}},
                {"Type": 1, "GroupID": ["unresolved"], "Description": {"Value": "Older Software Release:Exploitation Detected"}},
            ],
            "CVSSScoreSets": [
                {"BaseScore": 9.0, "TemporalScore": 8.0, "IsTemporalScoreFieldSpecified": False, "Vector": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", "ProductID": ["x64"]},
                {"BaseScore": 7.1, "TemporalScore": 7.0, "IsTemporalScoreFieldSpecified": True, "ProductID": ["next"]},
                {"BaseScore": 0.0, "ProductID": ["arm"]},
                {"BaseScore": 10.0, "ProductID": ["other"]},
            ],
            "RevisionHistory": [
                {"Number": "2.1", "Date": "2026-12-16T01:05:00", "Description": {"Value": "<p>Changed FAQ.</p><script>evil()</script>"}},
                {"Number": "2.0", "Date": "2026-12-16", "Description": {"Value": "<p>Updated &amp; reviewed.</p>"}},
                {"Number": "1.0", "Date": "2026-12-08", "Description": {"Value": "Published."}},
            ],
            "Remediations": [
                {"Type": 2, "ProductID": ["x64"], "Description": {"Value": "1234567"}, "FixedBuild": "10.0.26100.1000", "RestartRequired": {"Value": "Yes"}, "SubType": "Security Update", "URL": "https://support.microsoft.com/help/1234567"},
                {"Type": 2, "ProductID": ["x64", "arm"], "Description": {"Value": "KB1234568"}, "FixedBuild": "https://aka.ms/OfficeSecurityReleases", "RestartRequired": {"Value": "No"}, "SubType": "Security Hotpatch Update", "URL": "https://evil.example/"},
                {"Type": 3, "ProductID": ["next"], "SubType": "Release Notes", "URL": "https://support.microsoft.com/help/1234569"},
                {"Type": 6, "ProductID": ["next"], "Description": {"Value": "1234569"}, "URL": "https://support.microsoft.com/help/1234569"},
                {"Type": 2, "ProductID": ["other"], "Description": {"Value": "1234999"}},
                {"Type": 2, "Description": {"Value": "No scoped package"}, "ProductID": []},
            ],
        }],
    }


def enriched(p=None):
    p = p or fixture()
    records = parse_cvrf("msrc", URL, p, "2026-12-08")
    return records, enrich_msrc_records(p, records, product_group)


class CVEDetailTests(unittest.TestCase):
    def test_preserves_base_records_and_ids(self):
        p = fixture()
        records = parse_cvrf("msrc", URL, p, "2026-12-08")
        old = copy.deepcopy(records)
        rows = enrich_msrc_records(p, records, product_group)
        self.assertEqual(records, old)
        self.assertEqual([r["id"] for r in rows], [r["id"] for r in records])
        self.assertTrue(all(r.get("detail_document") == "2026-Dec" for r in rows))
        self.assertTrue(all(r.get("source_id") == "msrc" for r in rows))

    def test_actual_product_scope_and_conflicting_exploitation_not_collapsed(self):
        _, rows = enriched()
        a, b = (next(x for x in rows if x["version"] == v) for v in ("24H2", "25H2"))
        self.assertEqual({x["product_id"] for x in a["affected_products"]}, {"x64", "arm"})
        self.assertEqual({x["product_id"] for x in b["affected_products"]}, {"next"})
        self.assertEqual(len(a["exploitation"]), 2)
        self.assertEqual(len(b["exploitation"]), 1)
        # Confirmed exploitation flag remains independent of exploitability.
        g = next(x for x in a["exploitation"] if x["scope"] == "CVE-wide")
        self.assertEqual(g["exploited"], "Yes")
        self.assertEqual(g["publicly_disclosed"], "No")
        self.assertEqual(g["latest_software_release"], "Exploitation More Likely")
        self.assertNotIn("older_software_release", g)
        local = next(x for x in a["exploitation"] if x["scope"] == "Product-specific")
        self.assertEqual(local["products"], ["Windows 11 Version 24H2 for ARM64-based Systems"])
        self.assertEqual(local["exploited"], "No")

    def test_cvss_product_scope_and_temporal_flag(self):
        _, rows = enriched()
        a, b = (next(x for x in rows if x["version"] == v) for v in ("24H2", "25H2"))
        self.assertEqual({x["base_score"] for x in a["cvss_scores"]}, {0, 9})
        self.assertTrue(all("temporal_score" not in x for x in a["cvss_scores"]))
        self.assertEqual(b["cvss_scores"][0]["temporal_score"], 7.0)

    def test_revision_text_plain_and_ordered(self):
        _, rows = enriched()
        revision = rows[0]["revision_history"]
        self.assertEqual([x["number"] for x in revision], ["2.1", "2.0", "1.0"])
        self.assertEqual(revision[0]["description"], "Changed FAQ.")
        self.assertEqual(revision[1]["description"], "Updated & reviewed.")
        self.assertEqual(rows[0]["revision_count"], 3)

    def test_remediation_keeps_alternatives_and_trust_boundary(self):
        _, rows = enriched()
        a, b = (next(x for x in rows if x["version"] == v) for v in ("24H2", "25H2"))
        rems = a["msrc_remediations"]
        self.assertCountEqual([x["kb"] for x in rems], ["KB1234567", "KB1234568"])
        hot = next(x for x in rems if x["kb"] == "KB1234568")
        self.assertEqual(hot["restart"], "No")
        self.assertEqual(hot["build_reference"], "https://aka.ms/OfficeSecurityReleases")
        self.assertNotIn("build", hot)
        self.assertNotIn("url", hot)
        self.assertTrue(all("kb" not in x for x in b["msrc_remediations"]))
        self.assertCountEqual([x["type_code"] for x in b["msrc_remediations"]], [3, 6])

    def test_compound_build_preserved_as_text_not_numeric_build(self):
        p = fixture()
        p["Vulnerability"][0]["Remediations"][0]["FixedBuild"] = "2.0.50727.1234 AND 4.8.1234.0"
        _, rows = enriched(p)
        rem = next(x for r in rows for x in r["msrc_remediations"] if x.get("kb") == "KB1234567")
        self.assertEqual(rem["fixed_build_text"], "2.0.50727.1234 AND 4.8.1234.0")
        self.assertNotIn("build", rem)

    def test_missing_or_malformed_exploitation_unknown(self):
        p = fixture()
        p["Vulnerability"][0]["Threats"] = [
            {"Type": 3, "ProductID": ["x64"], "Description": {"Value": "Critical"}},
            {"Type": 1, "ProductID": "x64", "Description": {"Value": "Exploited:Yes"}},
            {"Type": 1, "ProductID": [None], "Description": {"Value": "Exploited:Yes"}},
            {"Type": 1, "GroupID": ["unresolved"], "Description": {"Value": "Exploited:Yes"}},
        ]
        _, rows = enriched(p)
        self.assertTrue(all(not r["exploitation"] for r in rows))

    def test_revision_bound_and_untrusted_url(self):
        p = fixture()
        p["Vulnerability"][0]["RevisionHistory"] = [
            {"Number": str(i), "Date": "2026-12-16", "Description": {"Value": "Synthetic revision"}}
            for i in range(1, 21)
        ]
        _, rows = enriched(p)
        self.assertTrue(all(r["revision_count"] == 20 for r in rows))
        self.assertTrue(all(len(r["revision_history"]) == 10 for r in rows))
        self.assertEqual(rows[0]["revision_history"][0]["number"], "20")

    def test_selection_prioritizes_exploited_and_balances_products(self):
        def row(i, product, version, severity="Critical", status=None):
            return {"id": str(i), "product": product, "version": version, "severity": severity,
                    "updated_at": "2026-12-16", "affected_products": [{"name": product}],
                    "exploitation": [status] if status else []}
        rows = [row(i, "Windows 11", "24H2") for i in range(150)]
        rows += [row(151, ".NET Framework", "26H2", "Important", {"exploited": "Yes"}),
                 row(152, "Microsoft Office", "", "Important", {"publicly_disclosed": "Yes"}),
                 row(153, ".NET", "", "Important"),
                 row(154, "Windows 11", "25H2")]
        selected = select_msrc_details(rows, 5)
        self.assertEqual(len(selected), 5)
        self.assertEqual([r["id"] for r in selected[:2]], ["151", "152"])
        self.assertIn(".NET", {r["product"] for r in selected})
        self.assertIn("25H2", {r["version"] for r in selected})
        self.assertEqual(selected, select_msrc_details(list(reversed(rows)), 5))
        self.assertNotIn("detail_selection", rows[0])

    def test_no_detail_candidates(self):
        self.assertEqual(select_msrc_details([{"id": "group", "cves": ["CVE-2026-12345"]}]), [])
        for bad in (0, 101, True, "10"):
            with self.assertRaises(ValueError):
                select_msrc_details([], bad)


if __name__ == "__main__":
    unittest.main()
