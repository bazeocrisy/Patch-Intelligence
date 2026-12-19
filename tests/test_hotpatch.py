import datetime as dt
import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.hotpatch import parse_hotpatch_support,HOTPATCH_SUPPORT_URL

class HotpatchSupplementTests(unittest.TestCase):
    def row(self,href,title):
        return f'<li><a class="learnRenderLeftNavLink" href="{href}">{title}</a></li>'
    def parse(self,body):
        return parse_hotpatch_support("win-hotpatch-support",HOTPATCH_SUPPORT_URL,"<main>"+body+"</main>",dt.date(2026,12,19))
    def test_three_builds_and_distinct_standalone(self):
        row = self.row("test-oob","December 14, 2026—Hotpatch KB5144098 (OS Build 26300.10191, 26200.10191 and 26100.10191) Out-of-band")
        standalone=self.row("test-standalone-cbs-hotpatch","December 8, 2026—KB5141820 Security Update for Windows PowerShell (OS Builds 26300.10185, 26200.10185, and 26100.10185)")
        standard=self.row("calendar","December 8, 2026—Hotpatch KB5135659 (OS Builds 26300.10185, 26200.10185, and 26100.10185)")
        server=self.row("../../windows-server-2025/2026/other","December 14, 2026—Hotpatch KB5143994 (OS Build 26100.33923) Out-of-band")
        def check(rows):
            self.assertEqual(len(rows),6)
            self.assertEqual(set(x['kb'] for x in rows),{'KB5144098','KB5141820'})
            self.assertEqual({x['version'] for x in rows},{'24H2','25H2','26H2'})
            self.assertEqual(len({x['id'] for x in rows}),6)
            self.assertTrue(all(x['servicing_path']=='Hotpatch' for x in rows))
        a=self.parse(row+row+server+standalone+standard)
        check(a)
        b=self.parse(standalone+standard+server+row)
        self.assertEqual({x['id'] for x in a},{x['id'] for x in b})
    def test_no_valid_provider_shape_raises(self):
        with self.assertRaises(ValueError):
            self.parse('<h1>Unexpected page</h1>')
    def test_calendar_only_is_legitimate_empty(self):
        row=self.row("normal","December 8, 2026—Hotpatch KB5135659 (OS Build 26300.10185)")
        self.assertEqual(self.parse(row),[])
    def test_reject_future(self):
        row=self.row("future","December 20, 2026—Hotpatch KB5144999 (OS Build 26300.10200) Out-of-band")
        self.assertEqual(self.parse(row),[])

if __name__=="__main__":unittest.main()
