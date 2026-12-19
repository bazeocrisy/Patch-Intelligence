"""Offline fixtures exercise Catalog structure, scoped Support evidence and failure semantics."""
import datetime as dt
import unittest
from concurrent.futures import Future
from unittest.mock import patch

from scripts import collect as c
from scripts import framework_feed as f

NOW = dt.date(2026,12,19)
KB='KB1234567'
GUID_X='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
GUID_A='11111111-2222-3333-4444-555555555555'

def row(v='24H2',architecture='x64',kb=KB,last='12/8/2026',month='2026-12',kind='',cls='Security Updates',guid=GUID_X,product='Windows 11'):
    title=f'{month} Cumulative Update{kind} for .NET Framework 3.5 and 4.8.1 for Windows 11, version {v} for {architecture} ({kb})'
    return f'''<tr><td></td><td><a id="{guid}_link" onclick='goToDetails("{guid}");'>{title}</a></td><td>{product}</td><td>{cls}</td><td>{last}</td><td>n/a</td><td>0</td><td></td></tr>'''

def catalog(*body,total=None):
    n=len(body)
    total=n if total is None else total
    return f'''<html><body><span>Updates: 1 - {n} of {total} (page 1 of {1 if total==n else 2})</span>
    <table id="ctl00_catalogBody_updateMatches"><tr><th></th><th>Title</th><th>Products</th><th>Classification</th><th>Last Updated</th><th>Version</th><th>Size</th><th>Download</th></tr>'''+''.join(body)+'</table></body></html>'

def support(scope='24H2',kb=KB,release='December 8, 2026',security='CVE-2026-12345',restart='You must restart the computer after you apply this update if any affected files are being used.'):
    return f'''<main><h1>{release}-{kb} Cumulative Update for .NET Framework 3.5 and 4.8.1 for Windows 11, version {scope}</h1>
    <p>Release date: {release}</p><h2>Summary</h2><h3>Security improvements</h3><p>{security}</p>
    <h2>Known issues in this update</h2><p>CVE-2026-99999</p>
    <h2>Restart requirement</h2><p>{restart}</p><h2>How to obtain help and support for this update</h2>
    </main>'''

def ready(value=None,error=None):
    fut=Future()
    if error: fut.set_exception(error)
    else: fut.set_result(value)
    return fut

def parse(markup,v='24H2',help_markup=None,help_failure=None):
    with patch.object(f,'_kb_html',return_value=ready(help_markup or support(),help_failure)), patch.object(f,'_learn_facts',return_value={}):
        return f.parse_framework_catalog('framework-'+v.lower(),f.FRAMEWORK_CATALOG_URLS[v],markup,NOW)

class FrameworkFeedTests(unittest.TestCase):
    def test_exact_catalog_group_and_support_scope(self):
        r=parse(catalog(row(),row(architecture='arm64',guid=GUID_A)))[0]
        self.assertEqual(r['kb'],KB)
        self.assertEqual(r['product'],'.NET Framework')
        self.assertEqual(r['category'],'Framework cumulative update')
        self.assertEqual(r['released_at'],'2026-12-08')
        self.assertEqual(r['updated_at'],'2026-12-08')
        self.assertEqual(r['framework_versions'],'3.5 and 4.8.1')
        self.assertFalse(r['build'])
        self.assertEqual(r['architecture'],'arm64, x64')
        self.assertEqual(r['cves'],['CVE-2026-12345'])
        self.assertEqual(r['restart'],'Required if affected files are in use')
        self.assertEqual({x['url'] for x in r['catalog_packages']},{f.CATALOG_DETAIL+GUID_X,f.CATALOG_DETAIL+GUID_A})
        self.assertEqual(r['url'],'https://support.microsoft.com/help/1234567')
    def test_shared_kb_distinct_versions(self):
        a=parse(catalog(row()),help_markup=support('24H2, Windows 11, version 25H2'))[0]
        b=parse(catalog(row(v='25H2')),'25H2',support('24H2, Windows 11, version 25H2'))[0]
        self.assertNotEqual(a['id'],b['id'])
        self.assertEqual(a['released_at'],b['released_at'])
    def test_wrong_version_catalog_only(self):
        r=parse(catalog(row(v='26H2',last='12/11/2026')),'26H2',support('24H2'))[0]
        self.assertEqual(r['released_at'],'')
        self.assertEqual(r['updated_at'],'2026-12-11')
        self.assertEqual(r['reported_month'],'2026-12')
        self.assertEqual(r['cves'],[])
        self.assertEqual(r['restart'],'Check KB')
        self.assertEqual(r['url'],f.CATALOG_DETAIL+GUID_X)
        self.assertIn('does not confirm',r['detail_status'])
    def test_support_heading_without_version_word(self):
        x=support('26H2').replace('Windows 11, version 26H2','Windows 11 26H2')
        self.assertEqual(f.parse_framework_support(KB,'26H2',x,NOW)['released_at'],'2026-12-08')
    def test_shared_scope_excludes_server_version(self):
        a=f.parse_framework_support(KB,'24H2',support('25H2 and Microsoft server operating system 24H2'),NOW)
        self.assertIn('does not confirm',a['detail_status'])
    def test_missing_support_preserves_catalog_not_assumed_release(self):
        x=parse(catalog(row(last='12/11/2026')),help_failure=TimeoutError())[0]
        self.assertFalse(x['released_at'])
        self.assertEqual(x['updated_at'],'2026-12-11')
        self.assertEqual(x['detail_status'],'Support article not verified')
        self.assertFalse(x['cves'])
    def test_lastupdated_is_not_release(self):
        x=parse(catalog(row(last='12/11/2026')))[0]
        self.assertEqual(x['released_at'],'2026-12-08')
        self.assertEqual(x['updated_at'],'2026-12-11')
    def test_preview_has_no_new_security(self):
        x=parse(catalog(row(kind=' Preview',cls='Updates')),
                help_markup=support(security='There are no new security improvements in this release. CVE-2026-12345'))[0]
        self.assertEqual(x['update_type'],'Cumulative update preview')
        self.assertEqual(x['cves'],[])
        self.assertIn('no new security improvements',x['summary'])
    def test_stable_key_when_arch_listing_changes(self):
        a=parse(catalog(row()))[0]
        b=parse(catalog(row(),row(architecture='arm64',guid=GUID_A)))[0]
        self.assertEqual(a['id'],b['id'])
    def test_parser_ignores_unrelated_product(self):
        r=parse(catalog(row(),row(v='25H2',guid=GUID_A,product='Microsoft Server Operating System-24H2')))
        self.assertEqual(len(r),1)
        self.assertEqual(r[0]['version'],'24H2')
    def test_partial_recent_pagination_fails(self):
        with self.assertRaisesRegex(ValueError,'uninspected page'):
            parse(catalog(row(),total=30))
    def test_pagination_older_than_window_is_accepted(self):
        r=parse(catalog(row(),row(kb='KB1234568',last='8/1/2026',month='2026-08',guid=GUID_A),total=40))
        self.assertEqual(len(r),1)
    def test_missing_table_schema_fails(self):
        for markup in ['<main>Sign-in page</main>',catalog(row()).replace('Last Updated','Release Date'),catalog(row()).replace('goToDetails','unknownAction')]:
            with self.assertRaises(ValueError):parse(markup)
    def test_descending_timestamp_guard(self):
        with self.assertRaisesRegex(ValueError,'newest-first'):
            parse(catalog(row(last='11/1/2026'),row(kb='KB1234568',guid=GUID_A,last='12/1/2026')))
    def test_old_records_no_false_recent(self):
        self.assertEqual(parse(catalog(row(last='1/2/2026',month='2026-01'))),[])
    def test_future_update_not_treated_as_release(self):
        self.assertEqual(parse(catalog(row(last='12/20/2026'))),[])
    def test_malformed_support_does_not_invent_facts(self):
        x=parse(catalog(row()),help_markup=support(kb='KB7654321'))[0]
        self.assertEqual(x['detail_status'],'Support article not verified')
        self.assertFalse(x['released_at'])
    def test_learn_release_matching_exact_product_and_kb(self):
        u='https://learn.microsoft.com/en-us/dotnet/framework/release-notes/2026/12-08-december-cumulative-update'
        markup=f'''<main><p>Released December 8, 2026</p><table><tr><th>Product version</th><th>Cumulative update</th></tr><tr><td>Windows 11, version 24H2</td><td></td></tr><tr><td>.NET Framework 3.5, 4.8.1</td><td><a href="https://support.microsoft.com/kb/{KB[2:]}">{KB[2:]}</a></td></tr><tr><td>Windows Server 2025</td><td></td></tr><tr><td>.NET Framework 3.5</td><td><a href="https://support.microsoft.com/kb/{KB[2:]}">{KB[2:]}</a></td></tr></table></main>'''
        facts=f.parse_learn_release(KB,'24H2',u,'2026-12-08',markup)
        self.assertEqual(facts['released_at'],'2026-12-08')
        self.assertEqual(facts['learn_framework_versions'],'3.5, 4.8.1')
        self.assertNotIn('restart',facts)
        self.assertFalse(f.parse_learn_release(KB,'25H2',u,'2026-12-08',markup))
        self.assertFalse(f.parse_learn_release(KB,'24H2',u,'2026-12-07',markup))
    def test_learn_link_discovery_is_narrow(self):
        markup='<main><ul><li>December 8, 2026 - <a href="2026/12-08-december-cumulative-update">cumulative update</a></li><li>December 10, 2026 - <a href="https://evil.example/2026/12-10-other">cumulative update</a></li><li>November 1, 2026 - <a href="2026/11-01-november">cumulative update</a></li></ul></main>'
        self.assertEqual(f.parse_learn_release_links(markup,'2026-12',NOW),[('https://learn.microsoft.com/en-us/dotnet/framework/release-notes/2026/12-08-december-cumulative-update','2026-12-08')])
    def test_merged_snapshot_has_safe_urls(self):
        from scripts.validate_site import validate_snapshot
        result=parse(catalog(row()))
        src=c.Source('framework-24h2','Framework','https://www.catalog.update.microsoft.com/Search.aspx?q=NET+Framework+windows+11+24H2', f.parse_framework_catalog)
        snap=c.merge({},[(src,result,'')],dt.datetime(2026,12,19,20,tzinfo=dt.timezone.utc))
        self.assertEqual(validate_snapshot(snap),(1,1,0))

if __name__=='__main__':unittest.main()
