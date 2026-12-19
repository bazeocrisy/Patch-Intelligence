import unittest, copy
from scripts.validate_brief import validate
class ValidateBrief(unittest.TestCase):
    def setUp(self):
        self.s={"generated_at":"2026-12-19T11:37:00Z","coverage":{"failed":0},"records":[{"id":"known"}]}
        self.a={"schema_version":1,"generated_at":"2026-12-19T12:00:00Z","snapshot_generated_at":self.s["generated_at"],"status":"ok","summary":"Test commentary.","bullets":[{"text":"Test evidence","record_ids":["known"]}],"caveats":["Not tenant data"]}
    def test_good(self):
        self.assertTrue(validate(self.a,self.s))
    def test_wrong_snapshot(self):
        self.a["snapshot_generated_at"]="stale"
        with self.assertRaises(ValueError): validate(self.a,self.s)
    def test_unknown_record(self):
        self.a["bullets"][0]["record_ids"]=["invented"]
        with self.assertRaises(ValueError): validate(self.a,self.s)
    def test_partial(self):
        self.s["coverage"]["failed"]=1
        with self.assertRaises(ValueError): validate(self.a,self.s)
        self.a["status"]="partial"
        self.assertTrue(validate(self.a,self.s))
    def test_invalid_refs(self):
        for refs in ([], "known", [None]):
            self.a["bullets"][0]["record_ids"]=refs
            with self.assertRaises(ValueError): validate(self.a,self.s)
    def test_invalid_timestamp(self):
        for stamp in (None, 4, "2026-12-19T12:00:00", "not-a-date"):
            self.a["generated_at"]=stamp
            with self.assertRaises(ValueError): validate(self.a,self.s)
    def test_too_long(self):
        self.a["summary"]="x"*1801
        with self.assertRaises(ValueError): validate(self.a,self.s)
if __name__=="__main__": unittest.main()
