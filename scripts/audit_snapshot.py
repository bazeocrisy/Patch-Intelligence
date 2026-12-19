"""Independent release-gate check of the static site's published JSON.
No network or private data access; run on collected snapshot and archive paths.
"""
import re,json,sys,datetime,collections
from pathlib import Path
from urllib.parse import urlsplit
from html.parser import HTMLParser

BASE=Path(__file__).resolve().parents[1]/'docs'
checks=[]
def check(condition,label):
    checks.append((bool(condition),label))
def official(url):
    try:
        u=urlsplit(url)
        return u.scheme=='https' and u.hostname and not u.username and not u.password and (
            u.hostname=='microsoft.com' or u.hostname.endswith('.microsoft.com') or
            u.hostname in ('aka.ms','go.microsoft.com') or
            u.hostname=='dotnet.microsoft.com' or
            (u.hostname=='github.com' and any(u.path.lower().startswith(p) for p in ('/microsoft/','/dotnet/','/microsoftdocs/'))))
    except (TypeError,ValueError):
        return False

class Site(HTMLParser):
    def __init__(self):
        super().__init__();self.ids=[];self.labels=[];self.anchors=[];self.scripts=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag=='label' and a.get('for'): self.labels.append(a['for'])
        if tag=='a': self.anchors.append(a)
        if tag=='script': self.scripts.append(a)
s=Site();s.feed((BASE/'index.html').read_text())
check(len(set(s.ids))==len(s.ids),'HTML IDs unique')
check(all(i in s.ids for i in s.labels),'Static labels have targets')
check(all(a.get('target')!='_blank' or 'noopener' in a.get('rel','').split() for a in s.anchors),'External target links protected with noopener')
check(all(not a.get('src','').startswith(('http://','https://')) for a in s.scripts),'No external JavaScript dependencies')
check(all(i in s.ids for i in ('content','view-briefing','view-updates','view-issues','view-archive','view-sources')),'Dashboard and core navigation present')

p=BASE/'data/latest.json'
if p.exists():
    snap=json.loads(p.read_text()); rec=snap.get('records',[]); src=snap.get('sources',[])
    check(snap.get('schema_version')==1,'Snapshot schema version 1')
    check(bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(snap.get('date','')))),'Snapshot has date')
    check(len({r.get('id') for r in rec})==len(rec),'Record IDs unique')
    check(len({r.get('id') for r in src})==len(src),'Source IDs unique')
    ids={r.get('id') for r in rec}; source_ids={r.get('id') for r in src}
    check(all(r.get('id') and r.get('title') and r.get('product') for r in rec),'Every record has ID, title and product')
    check(all(r.get('source_id') in source_ids for r in rec),'Every record maps to a registered source')
    invalid=[(r.get('id'),r.get('url')) for r in rec if not official(r.get('url'))]
    check(not invalid,f'Official HTTPS evidence links only ({len(invalid)} invalid)')
    check(all(official(s.get('url')) for s in src),'Official HTTPS source registry links only')
    check(all(r.get('change') in ('new','revised','unchanged') for r in rec),'All change states enumerated')
    changeids={r.get('id') for r in rec if r.get('change') in ('new','revised')}
    check(set(snap.get('changes',[]))==changeids,'Change index matches record change states')
    check(all(s.get('status') in ('ok','error') for s in src),'Source statuses enumerated')
    cov=snap.get('coverage',{})
    check(cov.get('total')==len(src),'Coverage denominator matches source registry')
    check(cov.get('successful')==sum(s.get('status')=='ok' for s in src),'Coverage successes counted correctly')
    check(cov.get('failed')==sum(s.get('status')=='error' for s in src),'Coverage failures counted correctly')
    check(not (cov.get('total',0)==0),'Snapshot includes registered source checks')
    check(all(r.get('first_seen') and r.get('last_seen') for r in rec),'Record observation timestamps present')
    print('Coverage:',cov,'Records:',len(rec),'Products:',dict(collections.Counter(r.get('product') for r in rec)))
    if invalid: print('Invalid record links:',invalid[:15])
    archive=BASE/'data/archive'/f"{snap.get('date')}.json"
    check(archive.is_file(),'Current date archived')
    if archive.is_file():
        a=json.loads(archive.read_text())
        check(a.get('generated_at')==snap.get('generated_at'),'Daily archive timestamp matches snapshot')
else:
    check(False,'Live snapshot exists')
for passed,label in checks:
    print(f'{"PASS" if passed else "FAIL"} {label}')
print(f'Passed {sum(v for v,_ in checks)}/{len(checks)}')
sys.exit(0 if all(v for v,_ in checks) else 1)
