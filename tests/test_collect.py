"""Synthetic, offline regression fixtures: never published as source records."""
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from scripts import collect as c

UTC=dt.timezone.utc
D=dt.date(2026,12,19)
S=c.Source('fixture','Fixture','https://learn.microsoft.com/en-us/test',None)
def when(day,hour=12):return dt.datetime(2026,12,day,hour,tzinfo=UTC)
def rec(title='Example',status='Confirmed',key='one'):
    return c.record(S.id,key,'Windows 11','Known issue',title,S.url,released_at='2026-12-08',updated_at='2026-12-18',status=status,summary='Synthetic example.')
def health(status='Confirmed'):
    return f"""<main><table><thead><tr><th>Summary</th><th>Originating update</th><th>Status</th><th>Last updated</th></tr></thead><tbody><tr><td><a href="#fixturemsgdesc">Example issue</a><br>Example symptoms.</td><td>OS Build 26100.10000<br><a href="https://support.microsoft.com/help/1234567">KB1234567</a><br>2026-12-08</td><td>{status}</td><td>2026-12-18<br>15:00 PT</td></tr></tbody></table></main>"""

class CollectorTests(unittest.TestCase):
    def test_date_iso_time(self):
        self.assertEqual(c.iso_date('2026-12-19T01:05:00Z'),'2026-12-19')
        self.assertEqual(c.iso_date('December 19, 2026'),'2026-12-19')
        self.assertEqual(c.iso_date('unknown'),'')
    def test_urls(self):
        for url in ['http://learn.microsoft.com/foo','https://learn.microsoft.com.bad.com','https://evil.com','https://learn.microsoft.com@evil.com','https://learn.microsoft.com:80/foo']:
            with self.assertRaises(ValueError):c.safe_url(url)
        self.assertEqual(c.safe_href(S.url,'#fixture'),S.url+'#fixture')
    def test_health_identity_status_revisions(self):
        a=c.parse_health('win-24h2',S.url,health(),D)[0];b=c.parse_health('win-24h2',S.url,health('Resolved KB1234568'),D)[0]
        self.assertEqual(a['id'],b['id']);self.assertEqual(b['kb'],'KB1234567');self.assertEqual(b['resolution_kb'],'KB1234568')
        self.assertEqual(a['version'],'24H2');self.assertEqual(b['updated_at'],'2026-12-18')
    def test_missing_layout_fails(self):
        for parser in [c.parse_windows,c.parse_health,c.parse_office_history,c.parse_office_security,c.parse_defender,c.parse_intune]:
            with self.subTest(parser=parser.__name__):
                with self.assertRaises(ValueError):parser('win-24h2',S.url,'<main>Unexpected sign-in page</main>',D)
    def test_baseline_no_false_changes(self):
        a=c.merge({},[(S,[rec()],'')],when(18));self.assertTrue(a['baseline']);self.assertFalse(a['changes'])
        b=c.merge(a,[(S,[rec(status='Mitigated'),rec(key='two')],'')],when(18,15))
        self.assertTrue(b['baseline']);self.assertFalse(b['changes']);self.assertIsNone(b['previous_generated_at'])
    def test_change_retries(self):
        a=c.merge({},[(S,[rec()],'')],when(18))
        b=c.merge(a,[(S,[rec(status='Mitigated'),rec(key='two')],'')],when(19))
        self.assertFalse(b['baseline']);self.assertCountEqual([x['change'] for x in b['records']],['revised','new'])
        retry=c.merge(b,[(S,[rec(status='Mitigated'),rec(key='two')],'')],when(19,15))
        self.assertEqual(b['changes'],retry['changes']);self.assertEqual(retry['previous_generated_at'],a['generated_at'])
        nxt=c.merge(retry,[(S,[rec(status='Mitigated'),rec(key='two')],'')],when(20))
        self.assertFalse(nxt['changes'])
    def test_new_source_first_success_is_separate_baseline(self):
        a=c.merge({},[(S,[rec()],'')],when(18))
        n=c.Source('new-feed','New feed',S.url,None)
        one=c.record(n.id,'old','Microsoft Office','Office update','Old imported build',n.url,released_at='2026-01-01')
        b=c.merge(a,[(S,[rec()],'') ,(n,[],'Unavailable')],when(19))
        self.assertNotIn('initial_collection_date',b['sources'][1])
        d=c.merge(b,[(S,[rec()],'') ,(n,[one],'')],when(19,15))
        self.assertEqual(d['sources'][1]['initial_collection_date'],'2026-12-19')
        self.assertFalse(d['changes'])
        two=c.record(n.id,'new','Microsoft Office','Office update','New observation',n.url,released_at='2026-12-19')
        e=c.merge(d,[(S,[rec()],'') ,(n,[one,two],'')],when(19,16))
        self.assertFalse(e['changes'])
        three=c.record(n.id,'third','Microsoft Office','Office update','Later observation',n.url,released_at='2026-12-20')
        f=c.merge(e,[(S,[rec()],'') ,(n,[one,two,three],'')],when(20))
        self.assertEqual(f['changes'],[three['id']])
        self.assertEqual(f['sources'][1]['initial_collection_date'],'2026-12-19')
    def test_framework_optional_enrichment_retention(self):
        src=c.Source('framework-24h2','Framework',S.url,None)
        full=c.record(src.id,'kb',' .NET Framework'.strip(),'Framework cumulative update','Example',S.url,kb='KB1234567',version='24H2',released_at='2026-12-08',support_url=S.url,restart='Conditional',cves=['CVE-2026-12345'],detail_status='Support matched')
        a=c.merge({},[(src,[full],'')],when(18))
        missing=dict(full,released_at='',support_url='',restart='Check KB',cves=[],detail_status='Support not verified')
        b=c.merge(a,[(src,[missing],'')],when(19))
        retained=b['records'][0]; self.assertEqual(retained['released_at'],'');self.assertEqual(retained['restart'],'Check KB')
        self.assertEqual(retained['prior_verified_detail']['released_at'],'2026-12-08')
        self.assertEqual(retained['prior_verified_detail']['observed_at'],a['generated_at'])
        d=c.merge(b,[(src,[missing],'')],when(20));self.assertFalse(d['changes'])
        e=c.merge(d,[(src,[full],'')],when(21));self.assertNotIn('prior_verified_detail',e['records'][0])
    def test_initial_msrc_detail_expansion_not_a_new_cve(self):
        src=c.Source('msrc','MSRC',S.url,None)
        base=c.record(src.id,'cve','Windows 11','Security advisory','Synthetic advisory',src.url,cves=['CVE-2026-12345'],released_at='2026-12-08')
        a=c.merge({},[(src,[base],'')],when(18))
        enriched=dict(base,detail_selection='Coverage',exploitation=[{'exploited':'No'}])
        new=dict(base,id=src.id+':second',detail_selection='Coverage',exploitation=[])
        b=c.merge(a,[(src,[enriched,new],'')],when(19))
        self.assertFalse(b['changes'])
        self.assertEqual(b['sources'][0]['detail_initial_collection_date'],'2026-12-19')
        changed=dict(enriched,exploitation=[{'exploited':'Yes'}])
        d=c.merge(b,[(src,[changed,new],'')],when(20))
        self.assertEqual(d['changes'],[base['id']])
    def test_source_failure_retains_evidence(self):
        a=c.merge({},[(S,[rec()],'')],when(18));b=c.merge(a,[(S,[],'Unavailable')],when(19))
        self.assertEqual(b['coverage'],{'successful':0,'total':1,'failed':1});self.assertEqual(b['records'][0]['status'],'Confirmed')
        self.assertEqual(b['sources'][0]['last_success_at'],a['generated_at']);self.assertFalse(b['records'][0]['observed_in_latest'])
        self.assertFalse(b['changes'])
    def test_missing_not_resolved(self):
        a=c.merge({},[(S,[rec()],'')],when(18));b=c.merge(a,[(S,[],'')],when(19))
        self.assertEqual(b['records'][0]['status'],'Confirmed');self.assertFalse(b['records'][0]['observed_in_latest'])
        self.assertEqual(b['records'][0]['last_seen'],a['generated_at'])
    def test_recovery_on_same_day(self):
        a=c.merge({},[(S,[rec()],'')],when(18));b=c.merge(a,[(S,[],'Timeout')],when(19));d=c.merge(b,[(S,[rec(status='Mitigated')],'')],when(19,15))
        self.assertEqual(d['records'][0]['change'],'revised');self.assertEqual(d['coverage']['successful'],1)
    def test_office_status_no_synthetic_date(self):
        t='<main><h2>Word crashes and slow performance</h2><a href="/en-us/support/known-issues/synthetic">[FIXED] Example</a></main>'
        a=c.parse_office_issues('office-word','https://support.microsoft.com/en-us/support/known-issues/example',t,D)[0]
        self.assertEqual(a['released_at'],'');self.assertEqual(a['updated_at'],'');self.assertEqual(a['status'],'Fixed')
    def test_msrc_product_and_remediation_mapping(self):
        p={'ProductTree':{'FullProductName':[{'ProductID':'1','Value':'Windows 11 Version 24H2 for x64-based Systems'},{'ProductID':'2','Value':'Windows 11 Version 25H2 for x64-based Systems'},{'ProductID':'3','Value':'Unrelated Linux'}]},'Vulnerability':[{'CVE':'CVE-2026-12345','Title':{'Value':'Synthetic advisory'},'ProductStatuses':[{'ProductID':['1','2','3']}],'RevisionHistory':[{'Date':'2026-12-18T12:00:00Z'}],'Threats':[{'Type':3,'ProductID':['1'],'Description':{'Value':'Critical'}},{'Type':3,'ProductID':['2'],'Description':{'Value':'Important'}}],'Remediations':[{'Type':2,'ProductID':['1'],'Description':{'Value':'1234567'},'RestartRequired':{'Value':'Yes'},'FixedBuild':'10.0.26100.1234','SubType':'Security Update'},{'Type':2,'ProductID':['1'],'Description':{'Value':'1234568'},'RestartRequired':{'Value':'No'},'FixedBuild':'10.0.26100.1000','SubType':'Security Hotpatch Update'}]}]}
        a=c.parse_cvrf('msrc','https://api.msrc.microsoft.com/cvrf/v3.0/updates',p,'2026-12-08')
        by={r['version']:r for r in a}
        self.assertEqual(set(by),{'24H2','25H2'})
        self.assertEqual(by['24H2']['severity'],'Critical');self.assertEqual(by['25H2']['severity'],'Important')
        self.assertEqual(by['24H2']['updated_at'],'2026-12-18')
        self.assertEqual(by['25H2']['kb'],'');self.assertCountEqual([x['restart'] for x in by['24H2']['remediations']],['Yes','No'])
    def test_msrc_url_not_build(self):
        p={'ProductTree':{'FullProductName':[{'ProductID':'1','Value':'Microsoft Office LTSC 2024 for 64-bit editions'}]},'Vulnerability':[{'CVE':'CVE-2026-12345','Title':{'Value':'Synthetic advisory'},'ProductStatuses':[{'ProductID':['1']}],'Threats':[{'Type':3,'ProductID':['1'],'Description':{'Value':'Critical'}}],'Remediations':[{'Type':2,'ProductID':['1'],'FixedBuild':'https://aka.ms/OfficeSecurityReleases','SubType':'Security Update'}]}]}
        r=c.parse_cvrf('msrc','https://api.msrc.microsoft.com/cvrf/v3.0/updates',p,'2026-12-08')[0]
        self.assertEqual(r['remediations'][0]['build'],'')
        self.assertEqual(r['remediations'][0]['build_reference'],'https://aka.ms/OfficeSecurityReleases')
    def test_archive_atomic_and_index(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d);a=c.merge({},[(S,[rec()],'')],when(18));c.persist(path,a)
            b=c.merge(a,[(S,[rec(status='Mitigated')],'')],when(19));c.persist(path,b)
            latest=json.loads((path/'latest.json').read_text());idx=json.loads((path/'index.json').read_text())
            self.assertEqual(latest,b);self.assertEqual(len(idx['dates']),2);self.assertEqual(json.loads((path/idx['dates'][0]['path']).read_text()),b)

if __name__=='__main__':unittest.main()
