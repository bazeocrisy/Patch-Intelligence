"""Offline synthetic fixtures for the verified Microsoft Office source shapes.
These examples are test data only; they are never published as collected records.
"""
import datetime as dt
import unittest
from unittest.mock import patch

from scripts import collect as C
from scripts.office_feed import OFFICE_FEEDS, parse_perpetual_history, parse_channel_fixes

DAY=dt.date(2026,12,19)
PBASE='https://learn.microsoft.com/en-us/officeupdates/update-history-office-2024'
FBASE='https://learn.microsoft.com/en-us/officeupdates/current-channel'


def table(*entries):
    return ('<table><thead><tr><th>Release date</th><th>Version number</th></tr></thead><tbody>'
            + ''.join(f'<tr><td>{d}</td><td>Version {v} (Build {b})</td></tr>' for d,v,b in entries)
            + '</tbody></table>')


def perpetual(edition='2024'):
    return f'''<main><h1>Update history for Office {edition}</h1>
      <h2 id="volume-licensed">Volume licensed versions of Office LTSC {edition}</h2>
      {table(('December 17, 2026','2408','17932.10001'),('December 22, 2026','2408','17932.10002'))}
      <details><summary>Older versions</summary>{table(('January 14, 2025','2408','17932.90001'))}</details>
      <h2 id="retail">Retail versions of Office {edition}</h2>
      {table(('December 17, 2026','2611','20625.10001'),('December 08, 2026','2611','20625.90001'))}
      <details><summary>Older versions</summary>{table(('April 9, 2025','2503','18623.90001'))}</details>
      <h2>Unrelated section</h2>{table(('December 2, 2026','2611','00000.00001'))}</main>'''


def notes(headings,meta='2026-12-19'):
    return f'<html><head><meta name="ms.date" content="{meta}T00:00:00Z"></head><body><main>{headings}</main></body></html>'


def section(date,version='2611',build='20625.20000',body='',anchor='release'):
    return f'<h2 id="{anchor}">Version {version}: {date}</h2><p><em>Version {version} (Build {build})</em></p>{body}'


class OfficeFeedTests(unittest.TestCase):
    def parse_history(self,text):
        return parse_perpetual_history('office-2024',PBASE,text,DAY)

    def parse_notes(self,text,now=DAY,source='office-fixes-current'):
        return parse_channel_fixes(source,FBASE,text,now)

    def test_five_unique_independent_sources(self):
        self.assertEqual(len(OFFICE_FEEDS),5)
        self.assertEqual(len({r[0] for r in OFFICE_FEEDS}),5)
        self.assertTrue(all(C.safe_url(r[2]) for r in OFFICE_FEEDS))

    def test_perpetual_editions_old_tables_future_filter(self):
        records=self.parse_history(perpetual())
        self.assertEqual(len(records),5)
        by_build={r['build']:r for r in records}
        ltsc=by_build['17932.10001'];retail=by_build['20625.10001']
        self.assertEqual(ltsc['product'],'Office LTSC')
        self.assertEqual(ltsc['channel'],'Office LTSC 2024 Volume Licensed')
        self.assertEqual(ltsc['url'],PBASE+'#volume-licensed')
        self.assertEqual(retail['product'],'Microsoft Office')
        self.assertEqual(retail['channel'],'Office 2024 Retail')
        self.assertEqual(retail['url'],PBASE+'#retail')
        self.assertEqual(ltsc['released_at'],'2026-12-17')
        self.assertIn('17932.90001',by_build)
        self.assertIn('18623.90001',by_build)
        self.assertNotIn('17932.10002',by_build)
        self.assertNotIn('00000.00001',by_build)
        self.assertTrue(all(not r['kb'] and not r['cves'] and not r['updated_at'] for r in records))
        self.assertTrue(all(r['evidence_kind']=='Office product build history' for r in records))
        self.assertEqual(self.parse_history(perpetual()),records)

    def test_scope_edition_and_identity_distinct(self):
        # Identical build and date across editions remain separate observations.
        a=self.parse_history(perpetual().replace('20625.10001','17932.10001').replace('2611 (Build 17932.10001','2408 (Build 17932.10001'))
        rows=[r for r in a if r['build']=='17932.10001']
        self.assertEqual(len(rows),2)
        self.assertNotEqual(rows[0]['id'],rows[1]['id'])
        self.assertNotEqual(rows[0]['channel'],rows[1]['channel'])
        records=parse_perpetual_history('office-2021',PBASE,perpetual('2021'),DAY)
        self.assertEqual({r['channel'] for r in records},{'Office 2021 Retail','Office LTSC 2021 Volume Licensed'})

    def test_perpetual_missing_edition_or_schema_fails_closed(self):
        for text in ['<main>Sign in</main>', perpetual().replace('Retail versions of Office 2024','Unknown release edition'),perpetual().replace('Version number','Unexpected heading'),perpetual().replace('Version 2408 (Build 17932.10001)','unknown build')]:
            with self.subTest(text=text[:100]),self.assertRaises(ValueError):self.parse_history(text)

    def test_generic_features_excluded_specific_app_fixes_preserved(self):
        body='''<ul><li>Various fixes to functionality and performance.</li></ul>
        <h3>Feature updates</h3><h3>Word</h3><ul><li>New option.</li><li>Fixed layout in a feature example.</li></ul>
        <h3>Resolved issues</h3><h3>PowerPoint</h3><ul><li>Fixed a synthetic display issue.</li><li>Resolved a synthetic editor issue.</li></ul>
        <h3>Outlook</h3><ul><li>We fixed a synthetic notification issue.</li></ul>'''
        rs=self.parse_notes(notes(section('December 18',body=body)))
        self.assertEqual(len(rs),3)
        self.assertCountEqual([r['office_app'] for r in rs],['PowerPoint','PowerPoint','Outlook'])
        for r in rs:
            self.assertEqual(r['category'],'Office fixed issue')
            self.assertEqual(r['product'],'Microsoft 365 Apps')
            self.assertEqual(r['channel'],'Current Channel')
            self.assertEqual(r['released_at'],'2026-12-18')
            self.assertEqual(r['build'],'20625.20000')
            self.assertEqual(r['url'],FBASE+'#release')
            self.assertFalse(r['cves'])
            self.assertIn('do not transfer',r['summary'])
            self.assertEqual(r['reported_release_label'],'December 18')
        self.assertEqual(self.parse_notes(notes(section('December 18',body=body))),rs)

    def test_no_invention_generic_only_valid(self):
        self.assertEqual(self.parse_notes(notes(section('December 18',body='<ul><li>Various fixes to functionality and performance.</li></ul>'))),[])

    def test_year_rollover_and_explicit_year(self):
        description='<h3>Resolved issues</h3><h3>Word</h3><ul><li>Fixed a synthetic issue.</li></ul>'
        fixture=notes(section('January 4','2612','22333.12345',description,'a')+
                      section('December 30','2612','22333.11111',description,'b')+
                      section('December 10, 2026','2611','22333.10000',description,'c'),meta='2027-01-05')
        rs=self.parse_notes(fixture,now=dt.date(2027,1,5))
        self.assertEqual([r['released_at'] for r in rs],['2027-01-04','2026-12-30','2026-12-10'])
        self.assertTrue(all(r['release_date_provenance'] for r in rs))

    def test_same_date_multiple_channel_versions_no_assumed_app(self):
        body='<ul><li>Fixed a synthetic issue.</li></ul>'
        data=notes(section('December 18','2611','20625.20001',body,'a')+section('December 18','2610','20527.10001',body,'b'))
        rs=self.parse_notes(data,source='office-fixes-monthly')
        self.assertEqual(len(rs),2)
        self.assertEqual({r['office_app'] for r in rs},{'Application not specified'})
        self.assertEqual({r['channel'] for r in rs},{'Monthly Enterprise Channel'})
        self.assertEqual({r['released_at'] for r in rs},{'2026-12-18'})

    def test_rolled_back_current_channel_does_not_block_valid_releases(self):
        body='<h3>Resolved issues</h3><h3>PowerPoint</h3><ul><li>Fixed a synthetic issue.</li></ul>'
        rolled=section('December 21','2611','20625.20262',body,'rollback').replace('</em>', ' (Rolled back)</em>')
        current=section('December 24','2612','20729.20116',body,'current')
        fixture=notes(current+rolled,meta='2026-12-24')
        records=self.parse_notes(fixture,now=dt.date(2026,12,26))
        self.assertEqual([r['build'] for r in records],['20729.20116'])
        self.assertEqual(self.parse_notes(notes(rolled,meta='2026-12-24'),now=dt.date(2026,12,26)),[])
        with self.assertRaises(ValueError):
            self.parse_notes(notes(current+rolled.replace('Rolled back','Unknown status'),meta='2026-12-24'),now=dt.date(2026,12,26))

    def test_empty_stale_invalid_msdate_version_build_fail_closed(self):
        for text in ['<main>Sign in</main>',notes(section('December 18'),meta='2026-12-20'),notes(section('June 18'),meta='2026-06-19'),notes(section('December 18').replace('Build 20625.20000','Unknown')),notes(section('December 18').replace('<em>Version 2611','<em>Version 2610'))]:
            with self.subTest(text=text[:100]),self.assertRaises(ValueError):self.parse_notes(text)

    def test_independent_failed_source_preserves_retained_record(self):
        # A transient failure is explicit source degradation rather than deletion.
        src=C.Source('office-2024','test Office',PBASE,parse_perpetual_history)
        with patch.object(C,'fetch',return_value=perpetual()):good=C.run_source(src,DAY)
        self.assertEqual(good[2],'')
        with patch.object(C,'fetch',return_value='<main>Sign in</main>'):bad=C.run_source(src,DAY)
        self.assertNotEqual(bad[2],'')
        old=C.merge({},[good],dt.datetime(2026,12,18,12,tzinfo=dt.timezone.utc))
        latest=C.merge(old,[bad],dt.datetime(2026,12,19,12,tzinfo=dt.timezone.utc))
        self.assertEqual(len(old['records']),len(latest['records']))
        self.assertEqual(latest['sources'][0]['status'],'error')
        self.assertTrue(all(not r['observed_in_latest'] for r in latest['records']))
        self.assertEqual(latest['changes'],[])


if __name__=='__main__':
    unittest.main()
