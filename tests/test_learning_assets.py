"""Offline release gate for the learning layer; no external calls or live data assumptions."""
import json
import re
import subprocess
import unittest
from pathlib import Path
from urllib.parse import urlsplit
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'

class Pages(HTMLParser):
    def __init__(self, source):
        super().__init__(); self.ids=[]; self.scripts=[]; self.styles=[]; self.feed(source)
    def handle_starttag(self, tag, attrs):
        d=dict(attrs)
        if d.get('id'): self.ids.append(d['id'])
        if tag=='script' and d.get('src'): self.scripts.append(d['src'].split('?')[0])
        if tag=='link' and d.get('rel')=='stylesheet': self.styles.append(d['href'].split('?')[0])

class LearningAssetTests(unittest.TestCase):
    def test_learning_assets_are_local_and_present(self):
        page=Pages((DOCS/'index.html').read_text())
        self.assertIn('view-learning',page.ids); self.assertIn('learning-root',page.ids); self.assertIn('advanced-root',page.ids)
        self.assertEqual(len(page.ids),len(set(page.ids)))
        for name in ['learning.js','learning-content.js','learning-assess.js','product-insights.js','advanced-research.js']:
            self.assertIn(name,page.scripts); self.assertTrue((DOCS/name).is_file())
        for path in page.scripts+page.styles:
            self.assertNotIn('://',path); self.assertTrue((DOCS/path).is_file())
    def test_javascript_syntax(self):
        for path in ['app.js','dashboard.js','learning.js','learning-content.js','learning-assess.js','product-insights.js','advanced-research.js']:
            with self.subTest(path=path):
                result=subprocess.run(['node','--check',str(DOCS/path)],capture_output=True,text=True)
                self.assertEqual(result.returncode,0,result.stderr)
    @staticmethod
    def library():
        js=(DOCS/'learning-content.js').read_text()
        result=subprocess.run(['node','-e',js+'\nconsole.log(JSON.stringify(PI_LEARNING_CONTENT));'],capture_output=True,text=True)
        if result.returncode: raise RuntimeError(result.stderr)
        return json.loads(result.stdout)
    def test_teaching_library_has_unique_complete_concepts(self):
        lib=self.library(); concepts=lib['concepts']; self.assertGreaterEqual(len(concepts),15)
        self.assertEqual(len(concepts),len({c['id'] for c in concepts}))
        for c in concepts:
            for field in ['id','title','product','definition','explanation','example','check','source']:
                self.assertTrue(c.get(field),f'{c["id"]}: missing {field}')
            self.assertTrue(c['source'])
            self.assertTrue(c['check'].get('question') and c['check'].get('answer'), f'{c["id"]}: missing self-check explanation')
    def test_case_questions_have_valid_answer_and_explanation(self):
        cases=self.library()['cases']; self.assertGreaterEqual(len(cases),3)
        self.assertEqual(len(cases),len({c['id'] for c in cases}))
        for c in cases:
            self.assertTrue(c.get('scenario') and c.get('evidence') and c.get('analysis') and c.get('sources'))
            for q in c['questions']:
                self.assertGreaterEqual(len(q['choices']),2)
                self.assertIsInstance(q['answer'],int)
                self.assertTrue(0 <= q['answer'] < len(q['choices']))
                self.assertTrue(q.get('explanation'))
    def test_reference_hosts_are_known_official_sites(self):
        lib=self.library(); refs=[s for c in lib['concepts'] for s in c['source']]+[s for c in lib['cases'] for s in c['sources']]
        for ref in refs:
            url=urlsplit(ref['url']); host=url.hostname or ''
            self.assertEqual(url.scheme,'https'); self.assertIsNone(url.username)
            self.assertTrue(host=='microsoft.com' or host.endswith('.microsoft.com') or host in {'aka.ms','www.first.org','first.org','www.cisa.gov','cisa.gov'} or (host=='github.com' and re.match(r'^/(microsoft|dotnet|microsoftdocs)/',url.path,re.I)),ref['url'])
