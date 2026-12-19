"""Public-source collection only. Python 3.11+ standard library; no tenant/API keys."""
from __future__ import annotations
import argparse, calendar, concurrent.futures, datetime as dt, hashlib, json, logging, re, sys, tempfile
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
VERSION = 1
ET = ZoneInfo('America/New_York')
MAX_BYTES = 60_000_000
UA = 'PatchIntelligence/1.0 (public release information; no tenant access)'
VERSIONS = {'26100':'24H2','26200':'25H2','26300':'26H2'}
HOSTS = {'learn.microsoft.com','support.microsoft.com','www.microsoft.com','microsoft.com','api.msrc.microsoft.com','msrc.microsoft.com','portal.msrc.microsoft.com','builds.dotnet.microsoft.com','dotnet.microsoft.com','catalog.update.microsoft.com','www.catalog.update.microsoft.com'}
MONTH_RE = r'(?:January|February|March|April|May|June|July|August|September|October|November|December)'
ISO = re.compile(r'(?<!\d)(20\d\d-\d\d-\d\d)(?!\d)')
KB = re.compile(r'\bKB\d{6,8}\b', re.I)
BUILD = re.compile(r'\b\d{4,5}\.\d{1,6}\b')
CVE = re.compile(r'\bCVE-\d{4}-\d{4,}\b',re.I)

def compact(s): return ' '.join(str(s or '').split())
def first(pattern,s,default=''):
    m=pattern.search(s); return m.group(0) if m else default
def iso_date(s):
    s=compact(s)
    m=ISO.search(s)
    if m: return m.group(1)
    m=re.search(MONTH_RE+r'\s+\d{1,2},?\s+20\d\d',s,re.I)
    if m:
        try:return dt.datetime.strptime(m.group(0).replace(',',''),'%B %d %Y').date().isoformat()
        except ValueError:pass
    return ''
def month_first(s):
    m=re.search(MONTH_RE+r'\s+20\d\d',s,re.I)
    if m:return dt.datetime.strptime(m.group(0),'%B %Y').date().isoformat()
    return ''
def val(x):
    return compact(x.get('Value','')) if isinstance(x,dict) else compact(x)
def safe_url(url):
    p=urlsplit(url)
    if p.scheme!='https' or p.hostname not in HOSTS or p.username or p.password or p.port not in (None,443):
        raise ValueError('Unexpected non-Microsoft HTTPS URL')
    return url
def safe_href(base,href):
    try:return safe_url(urljoin(base,href))
    except (ValueError,TypeError):return safe_url(base)
class MicrosoftRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        safe_url(newurl)
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,as_json=False):
    safe_url(url)
    req=Request(url,headers={'User-Agent':UA,'Accept':'application/json' if as_json else 'text/html'})
    with build_opener(MicrosoftRedirect()).open(req,timeout=40) as res:
        safe_url(res.geturl())
        b=res.read(MAX_BYTES+1)
        if len(b)>MAX_BYTES:raise ValueError('Source response exceeds size limit')
        if as_json:return json.loads(b)
        return b.decode(res.headers.get_content_charset() or 'utf-8',errors='replace')

@dataclass(eq=False)
class Node:
    tag:str
    attrs:dict=field(default_factory=dict)
    children:list=field(default_factory=list)
    parent:Node|None=None
    def text(self):return compact(' '.join(x.text() if isinstance(x,Node) else x for x in self.children if not isinstance(x,Node) or x.tag not in {'script','style','svg'}))
    def walk(self,tags=None):
        for x in self.children:
            if isinstance(x,Node):
                if tags is None or x.tag in tags:yield x
                yield from x.walk(tags)
    def get(self,k,default=''):return self.attrs.get(k,default)
    def elements(self,tags=None):return [x for x in self.children if isinstance(x,Node) and (tags is None or x.tag in tags)]
class Tree(HTMLParser):
    VOID={'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}
    def __init__(self,markup):
        super().__init__(convert_charrefs=True);self.root=Node('root');self.stack=[self.root];self.feed(markup);self.close()
    def handle_starttag(self,t,a):
        n=Node(t,dict(a),parent=self.stack[-1]);self.stack[-1].children.append(n)
        if t not in self.VOID:self.stack.append(n)
    def handle_startendtag(self,t,a):
        n=Node(t,dict(a),parent=self.stack[-1]);self.stack[-1].children.append(n)
    def handle_endtag(self,t):
        for i in range(len(self.stack)-1,0,-1):
            if self.stack[i].tag==t:self.stack=self.stack[:i];return
    def handle_data(self,d):self.stack[-1].children.append(d)
def document(s):
    root=Tree(s).root
    return next(root.walk({'article','main'}),root)
def rows(t):
    return [r.elements({'th','td'}) for r in t.walk({'tr'}) if r.elements({'th','td'})]
def head(t):
    r=rows(t);return [x.text().lower() for x in r[0]] if r else []
def link(cell,base):
    a=next(cell.walk({'a'}),None)
    return safe_href(base,a.get('href')) if a else base
def rid(source,key):
    return source+':'+hashlib.sha256(key.casefold().encode()).hexdigest()[:24]
def record(s,key,product,category,title,url,**kw):
    # Stable IDs use provider keys or stable release identifiers, never mutable status/summary.
    out={'id':rid(s,key),'source_id':s,'product':product,'category':category,'title':compact(title),'url':safe_url(url),'released_at':'','updated_at':'','kb':'','build':'','version':'','severity':'','status':'','summary':'','cves':[]}
    out.update(kw)
    if not out['title']:raise ValueError('Missing record title')
    return out
def recent(date,now,days=100):
    if not date:return True
    return (now-dt.date.fromisoformat(date[:10])).days<=days and dt.date.fromisoformat(date[:10])<=now
def require(ok,what):
    if not ok:raise ValueError('Expected source schema not found: '+what)

def parse_windows(s,base,markup,now):
    doc=document(markup);out=[];found=set()
    for t in doc.walk({'table'}):
        h=head(t);hot=h[:3]==['month','update type','type']
        if not hot and h[:2]!=['servicing option','update type']:continue
        for cells in rows(t)[1:]:
            tx=[c.text() for c in cells];i=4 if hot else 3
            if len(tx)<i+2:continue
            b=tx[i];v=VERSIONS.get(b.split('.')[0],'')
            if not v:continue
            date=iso_date(tx[i-1]);kb=first(KB,tx[i+1]).upper()
            found.add(v+'-hot' if hot else v)
            if not date or not kb or not recent(date,now,125):continue
            label=tx[1]; typ=tx[2] if hot else ('Out-of-band' if 'OOB' in label else 'Monthly security update' if label.endswith(' B') else 'Non-security preview' if label.endswith(' D') else 'Windows release')
            category='Hotpatch' if hot else ('Out-of-band' if 'OOB' in label else 'Quality update')
            # Baseline is the standard release; avoid duplicate record while preserving separate servicing path.
            key=f'{v}|{kb}|{b}|{"hotpatch-calendar" if hot else "standard"}'
            out.append(record(s,key,'Windows 11',category,f'Windows 11 {v} {typ} · {kb}',link(cells[i+1],base),released_at=date,updated_at=date,kb=kb,build=b,version=v,status='Released',summary=f'{label} · {typ}. '+('Microsoft lists restart for this baseline.' if hot and 'Restart' in typ else 'Microsoft lists this in the hotpatch calendar.' if hot else f'Servicing option: {tx[0]}.'),servicing_path='Hotpatch calendar' if hot else 'Standard',update_type=label,restart='Required' if hot and 'Restart' in typ else 'Typically not required; check release notes' if hot and typ=='Hotpatch' else 'Check KB'))
    require(set(VERSIONS.values())<=found,'Windows release history for 24H2, 25H2 and 26H2')
    require({v+'-hot' for v in VERSIONS.values()}<=found,'Windows hotpatch calendars')
    require(out,'Windows current release records')
    return out

def parse_health(s,base,markup,now):
    v=s.removeprefix('win-').upper();doc=document(markup);out=[]
    tables=[t for t in doc.walk({'table'}) if head(t)==['summary','originating update','status','last updated']]
    require(tables,'Windows known issues summary table')
    for cells in rows(tables[0])[1:]:
        if len(cells)!=4:continue
        a=next(cells[0].walk({'a'}),None)
        if not a or not a.get('href').startswith('#'):continue
        title=a.text();summary=cells[0].text()
        if summary.startswith(title):summary=summary[len(title):].strip()
        orig=cells[1].text();status=cells[2].text();when=cells[3].text()
        updated=iso_date(when)
        resolved_kb=first(KB,status).upper()
        out.append(record(s,a.get('href'),'Windows 11','Known issue',title,safe_href(base,a.get('href')),version=v,released_at=iso_date(orig),updated_at=updated,kb=first(KB,orig).upper(),build=first(BUILD,orig),status=status,summary=f'Microsoft marks this issue {status}. Originating update date: {iso_date(orig)}. Read the issue details for symptoms, mitigation and scope.',resolution_kb=resolved_kb,observed_last_updated=when,originating_release_at=iso_date(orig)))
    # Explicit no-issues message accepted only when the provider actually says so.
    require(out or 'no known issues' in doc.text().lower(),'Windows known issues records or explicit no-known-issues notice')
    return out

def parse_office_history(s,base,markup,now):
    doc=document(markup);out=[]
    for t in doc.walk({'table'}):
        h=head(t)
        if h[:2]!=['year','release date']:continue
        for cells in rows(t)[1:]:
            if len(cells)<3:continue
            year=cells[0].text();date=iso_date(cells[1].text()+' '+year)
            if not date or not recent(date,now,100):continue
            for i,cell in enumerate(cells[2:],2):
                if i>=len(h):continue
                channel=rows(t)[0][i].text()
                if not channel:continue # future unnamed column is ambiguous; use current table for supported named builds
                for m in re.finditer(r'Version\s+(\d+)\s*\(Build\s+(\d+\.\d+)\)',cell.text()):
                    version,b=m.groups();a=next((a for a in cell.walk({'a'}) if b in a.text()),None);url=safe_href(base,a.get('href')) if a else base
                    out.append(record(s,f'{channel}|{b}|{date}','Microsoft 365 Apps','Office update',f'{channel} · Version {version} (Build {b})',url,released_at=date,updated_at=date,version=version,build=b,status='Released',summary=f'Microsoft lists this build for {channel}. Review the linked channel release notes for changes and applicability.',channel=channel))
    # Current channel table fills gaps when the release-history headings evolve.
    for t in doc.walk({'table'}):
        if head(t)[:4]!=['channel','version','build','latest release date']:continue
        for cells in rows(t)[1:]:
            if len(cells)<4:continue
            channel,version,b,date=[c.text() for c in cells[:4]];date=iso_date(date)
            if not date or not recent(date,now,100) or not re.fullmatch(r'\d+\.\d+',b):continue
            key=f'{channel}|{b}|{date}'
            if any(x['id']==rid(s,key) for x in out):continue
            out.append(record(s,key,'Microsoft 365 Apps','Office update',f'{channel} · Version {version} (Build {b})',base,released_at=date,updated_at=date,version=version,build=b,status='Released',summary=f'Microsoft lists this build in supported versions for {channel}.',channel=channel))
    require(out,'Microsoft 365 Apps dated version/build rows')
    return out

def parse_office_security(s,base,markup,now):
    doc=document(markup);out=[];date='';app='';anchor=''
    for node in doc.walk({'h2','h3','ul','p'}):
        text=node.text()
        if node.tag=='h2':date=iso_date(text);anchor=node.get('id');app=''
        elif date and recent(date,now,100):
            if node.tag=='h3':app=text
            elif node.tag=='p' and not app:
                for m in re.finditer(r'([^:]+):\s*Version\s+(\d+)\s*\(Build\s+(\d+\.\d+)\)',text):
                    name,version,b=m.groups();name=name.strip();product='Office LTSC' if 'LTSC' in name else 'Microsoft Office'
                    out.append(record(s,f'{date}|{name}|{b}',product,'Office security update',f'{name} · Security release {version} (Build {b})',safe_href(base,'#'+anchor),released_at=date,updated_at=date,version=version,build=b,status='Released',summary='Microsoft lists this Office build for the security release date. Review product and channel applicability.',channel=name))
            elif node.tag=='ul' and app:
                cves=sorted(set(x.upper() for x in CVE.findall(text)))
                if cves:
                    out.append(record(s,f'{date}|{app}', 'Microsoft Office','Office security update',f'{app} security fixes · {date}',safe_href(base,'#'+anchor),released_at=date,updated_at=date,status='Released',summary=f'Microsoft lists {len(cves)} CVE identifiers in this application section. Check individual MSRC advisories for affected Office products.',cves=cves))
    require(out,'Office security release date/build or CVE sections');return out

def parse_office_issues(s,base,markup,now):
    doc=document(markup);out=[];month='';active=False;seen=set()
    for n in doc.walk({'h2','a'}):
        if n.tag=='h2':
            txt=n.text();month=month_first(txt)
            active=('known issues' in txt.lower() and bool(month) and recent(month,now,125)) or (s.endswith('activation') and txt=='Office for Windows') or (s in {'office-word','office-excel','office-powerpoint'} and not re.search(r'feedback|help|resources|troubleshoot|contact us|features',txt,re.I))
        elif active:
            m=re.match(r'^\[([^]]+)\]\s*(.+)',n.text())
            if not m:continue
            state,title=m.groups()
            if state.upper() not in {'FIXED','WORKAROUND','INVESTIGATING','FIX ROLLING OUT','FIXED OR MITIGATED','RESOLVED','BY DESIGN','MITIGATED','CONFIRMED','KNOWN ISSUE','PARTIALLY FIXED','FIX AVAILABLE','FIX IN PROGRESS','DESIGN CHANGE'}:continue
            try:url=safe_url(urljoin(base,n.get('href')))
            except ValueError:continue
            key=urlsplit(url).path
            if key in seen:continue
            seen.add(key)
            product='Microsoft Office'
            out.append(record(s,key,product,'Known issue',title,url,released_at='',updated_at='',status=state.title(),summary=f'Microsoft Support lists this issue as {state.lower()}'+(f' in the {month[:7]} issue section.' if month else '.'),reported_month=month[:7] if month else ''))
    require(out,'Office issue links with explicit status');return out

def parse_defender(s,base,markup,now):
    doc=document(markup);nodes=[n for n in doc.walk() if 'Engine Version:' in n.text() and 'Platform Version:' in n.text() and 'Released:' in n.text()]
    candidates=sorted(nodes,key=lambda n:len(n.text()))
    for n in candidates[:20]:
        t=n.text()
        m=re.search(r'Version:\s*([\d.]+)\s*Engine Version:\s*([\d.]+)\s*Platform Version:\s*([\d.]+)\s*Released:\s*(\d{1,2}/\d{1,2}/\d{4}(?:\s+\d{1,2}:\d\d:\d\d\s+[AP]M)?)',t,re.I)
        if m:
            ver,engine,platform,display=m.groups();date=dt.datetime.strptime(display.split()[0],'%m/%d/%Y').date().isoformat()
            return [record(s,ver,'Microsoft Defender','Security intelligence',f'Defender intelligence {ver}',base,released_at=date,updated_at=date,version=ver,kb='KB2267602',status='Released',summary=f'Engine {engine}; platform {platform}. Microsoft reports release time {display} (timezone not specified on source).',engine=engine,platform=platform)]
    raise ValueError('Expected Defender security intelligence version block not found')

def parse_dotnet(s,base,payload,now):
    out=[];require(isinstance(payload.get('releases-index'),list),'.NET release metadata index')
    for x in payload['releases-index']:
        ch=x.get('channel-version','');ver=x.get('latest-release','');date=x.get('latest-release-date','')
        if not ch or not ver or not date or x.get('support-phase') not in {'active','maintenance','preview','go-live'}:continue
        meta=safe_url(x['releases.json']); security=x.get('security')
        out.append(record(s,f'{ch}|{ver}','.NET','Security update' if security is True else 'Runtime update',f'.NET {ch} runtime {ver}',meta,released_at=date,updated_at=date,version=ch,build=ver,status='Released',summary=f'Latest runtime {x.get("latest-runtime","not listed")}; SDK {x.get("latest-sdk","not listed")}; support phase {x.get("support-phase","not listed")}. Security flag: {security if isinstance(security,bool) else "not listed"}.',security=security))
    require(out,'Supported .NET release channels');return out

def parse_intune(s,base,markup,now):
    doc=document(markup);out=[];date='';current=None;sections=[]
    for n in doc.walk({'h2','h4','p','li'}):
        if n.tag=='h2':
            if current:sections.append(current);current=None
            date=iso_date(n.text()) if n.text().startswith('Week of') else ''
        elif n.tag=='h4':
            if current:sections.append(current)
            current={'date':date,'title':n.text(),'anchor':n.get('id'),'body':[]} if date and recent(date,now,65) else None
        elif current and len(current['body'])<5 and n.text():current['body'].append(n.text())
    if current:sections.append(current)
    for x in sections:
        if not x['anchor']:continue
        body=' '.join(x['body'])
        # This public changelog is not live tenant heath; record only Windows / update / patch-related notices.
        if not re.search(r'windows|update|patch|hotpatch|defender|endpoint',x['title']+' '+body,re.I):continue
        out.append(record(s,x['anchor'],'Microsoft Intune','Service release',x['title'],safe_href(base,'#'+x['anchor']),released_at=x['date'],updated_at=x['date'],status='Published',summary='Public service update notice for the week beginning '+x['date']+'. Tenant rollout timing can differ; review the source for applicability.'))
    require(sections,'Intune dated public service release sections');return out

def product_group(name):
    n=name.lower()
    if '.net framework' in n:
        m=re.search(r'windows 11 version (2[456]h2)',n)
        if m:return ('.NET Framework',m.group(1).upper())
        return None
    m=re.match(r'windows 11 version (2[456]h2)',n)
    if m:return ('Windows 11',m.group(1).upper())
    if re.match(r'(?:microsoft )?\.net \d',n) and 'windows' in n:return ('.NET','')
    if 'office ltsc' in n and 'mac' not in n:return ('Office LTSC','2024' if '2024' in n else '2021' if '2021' in n else '')
    if 'microsoft 365 apps' in n:return ('Microsoft 365 Apps','')
    if 'microsoft office' in n and 'mac' not in n:return ('Microsoft Office','')
    if 'microsoft defender' in n:return ('Microsoft Defender','')
    if 'microsoft intune' in n:return ('Microsoft Intune','')
    return None

def product_map(tree):
    p={}
    def walk(x):
        if isinstance(x,dict):
            if isinstance(x.get('ProductID'),str) and isinstance(x.get('Value'),str):
                group=product_group(x['Value'])
                if group:p[x['ProductID']]=group
            for v in x.values():walk(v)
        elif isinstance(x,list):
            for v in x:walk(v)
    walk(tree);return p
def parse_cvrf(s,base,payload,doc_date):
    require(isinstance(payload.get('Vulnerability'),list) and isinstance(payload.get('ProductTree'),dict),'MSRC CVRF vulnerability/product schema')
    products=product_map(payload['ProductTree']);require(products,'MSRC requested product IDs')
    out=[]
    for vuln in payload['Vulnerability']:
        cve=compact(vuln.get('CVE'));title=val(vuln.get('Title'));groups={}
        if not CVE.fullmatch(cve) or not title:continue
        for st in vuln.get('ProductStatuses',[]):
            for pid in st.get('ProductID',[]):
                if pid in products:groups.setdefault(products[pid],set()).add(pid)
        for rem in vuln.get('Remediations',[]):
            for pid in rem.get('ProductID',[]):
                if pid in products:groups.setdefault(products[pid],set()).add(pid)
        dates=sorted({iso_date(x.get('Date','')) for x in vuln.get('RevisionHistory',[]) if iso_date(x.get('Date',''))})
        updated=dates[-1] if dates else doc_date
        issued=iso_date(vuln.get('ReleaseDate','')) if vuln.get('ReleaseDateSpecified') else dates[0] if dates else doc_date
        for (product,version),pids in groups.items():
            rems=[x for x in vuln.get('Remediations',[]) if x.get('Type')==2 and pids.intersection(x.get('ProductID',[]))]
            sev=sorted({val(x.get('Description')) for x in vuln.get('Threats',[]) if x.get('Type')==3 and pids.intersection(x.get('ProductID',[])) and val(x.get('Description'))})
            imp=sorted({val(x.get('Description')) for x in vuln.get('Threats',[]) if x.get('Type')==0 and pids.intersection(x.get('ProductID',[])) and val(x.get('Description'))})
            kbset=set()
            variants=[]
            for x in rems:
                k=val(x.get('Description'))
                k='KB'+k if re.fullmatch(r'\d{6,8}',k) else first(KB,k).upper()
                if k:kbset.add(k)
                b=compact(x.get('FixedBuild'));typ=compact(x.get('SubType'));restart=val(x.get('RestartRequired'))
                if k or b:
                    variant={'kb':k,'build':b if not b.startswith(('https://','http://')) else '','update_type':typ,'restart':restart}
                    if b.startswith(('https://','http://')):variant['build_reference']=b
                    variants.append(variant)
            # Keep alternative paths apart; do not collapse their different restart metadata.
            unique={json.dumps(v,sort_keys=True):v for v in variants};variants=[unique[k] for k in sorted(unique)]
            out.append(record(s,f'{cve}|{product}|{version}',product,'Security advisory',f'{cve} · {title}','https://msrc.microsoft.com/update-guide/vulnerability/'+cve,released_at=issued,updated_at=updated,version=version,kb=', '.join(sorted(kbset)),status='Published',severity=' / '.join(sev),summary=('Microsoft impact: '+', '.join(imp)+'. ' if imp else '')+'MSRC lists this advisory for '+product+(' '+version if version else '')+'. Consult the product-specific remedial paths and KBs before deployment.',cves=[cve],remediations=variants))
    return out

def collect_msrc(s,base,now):
    updates=fetch(base,True);require(isinstance(updates.get('value'),list),'MSRC updates index')
    # Current and preceding calendar months: old-document changes are not exhaustively monitored.
    prior=now.replace(day=1)-dt.timedelta(days=1)
    ids={now.strftime('%Y-%b'),prior.strftime('%Y-%b')}
    # Current month's document might not exist before Patch Tuesday. The index is authoritative.
    selected=[x for x in updates['value'] if x.get('ID') in ids]
    require(selected,'MSRC current/prior month documents')
    try:
        from .cve_details import enrich_msrc_records, select_msrc_details
    except ImportError:
        from cve_details import enrich_msrc_records, select_msrc_details
    out={}; detail_by_id={}
    for x in selected:
        p=fetch(safe_url(x['CvrfUrl']),True)
        rows=parse_cvrf(s,base,p,iso_date(x.get('InitialReleaseDate','')))
        for r in enrich_msrc_records(p,rows,product_group):
            old=detail_by_id.get(r['id'])
            if old is None or r['updated_at']>=old['updated_at']:detail_by_id[r['id']]=r
        for r in rows:
            old=out.get(r['id'])
            if old is None or r['updated_at']>=old['updated_at']:out[r['id']]=r
    require(out,'MSRC scoped security advisories');# Keep every scoped CVE searchable but publish compact per-product/severity indexes.
    # Publish bounded, prioritized individual details alongside the complete scoped
    # searchable index; never infer group-wide KB/build applicability.
    grouped={}
    for r in out.values():
        key=(r['released_at'][:7],r['product'],r['version'],r['severity'])
        grouped.setdefault(key,[]).append(r)
    indexes=[]
    for (month,product,version,severity), recs in grouped.items():
        cves=sorted({c for r in recs for c in r['cves']})
        # Normalize provider's URL-in-FixedBuild representation in the fingerprint
        # to retain prior baseline equivalence when a URL is displayed separately.
        def fingerprint_record(r):
            row=dict(r); rems=[]
            for v in r.get('remediations',[]):
                item=dict(v)
                if item.get('build_reference'):item['build']=item.pop('build_reference')
                rems.append(item)
            row['remediations']=sorted(rems,key=lambda v:json.dumps(v,sort_keys=True))
            return row
        fingerprint=hashlib.sha256(json.dumps([fingerprint_record(r) for r in sorted(recs,key=lambda r:r['id'])],sort_keys=True,separators=(',',':')).encode()).hexdigest()
        indexes.append(record(s,f'{month}|{product}|{version}|{severity}|index',product,'Security advisory',f'{month} · {product} {version} · {severity or "Unspecified severity"} CVE index','https://msrc.microsoft.com/update-guide',released_at=min(r['released_at'] for r in recs),updated_at=max(r['updated_at'] for r in recs),version=version,severity=severity,status='Published',cves=cves,summary=f'{len(cves)} distinct CVE IDs listed by MSRC for this product/severity group. CVE-specific KBs and prerequisites vary; verify each advisory individually.',advisory_count=len(cves),content_fingerprint=fingerprint))
    # Individual detail is a focused supplement, not the complete critical count.
    # Critical IDs remain fully represented in grouped searchable indexes.
    details=select_msrc_details(list(detail_by_id.values()),limit=96)
    require(details, "MSRC individual advisory detail product mapping")
    return indexes+details

try:
    from .hotpatch import HOTPATCH_SUPPORT_URL, parse_hotpatch_support
    from .office_feed import OFFICE_FEEDS
    from .framework_feed import FRAMEWORK_CATALOG_URLS, parse_framework_catalog
except ImportError:
    from hotpatch import HOTPATCH_SUPPORT_URL, parse_hotpatch_support
    from office_feed import OFFICE_FEEDS
    from framework_feed import FRAMEWORK_CATALOG_URLS, parse_framework_catalog

@dataclass(frozen=True)
class Source:
    id:str;name:str;url:str;parser:object;as_json:bool=False
SOURCES=[
 Source('win-release','Windows 11 release history + hotpatch calendars','https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information',parse_windows),
 Source('win-hotpatch-support','Microsoft Support hotpatch OOB and standalone history',HOTPATCH_SUPPORT_URL,parse_hotpatch_support),
 *[Source('win-'+v.lower(),f'Windows 11 {v} release health',f'https://learn.microsoft.com/en-us/windows/release-health/status-windows-11-{v.lower()}',parse_health) for v in VERSIONS.values()],
 Source('office-history','Microsoft 365 Apps update history','https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date',parse_office_history),
 *[Source(*entry) for entry in OFFICE_FEEDS],
 Source('office-security','Microsoft Office security releases','https://learn.microsoft.com/en-us/officeupdates/microsoft365-apps-security-updates',parse_office_security),
 *[Source('office-'+app,f'Office known issues · {app.title()}',f'https://support.microsoft.com/en-us/support/known-issues/fixes-or-workarounds-for-recent-issues-in-{slug}-for-windows',parse_office_issues) for app,slug in [('outlook','classic-outlook'),('word','word'),('excel','excel'),('powerpoint','powerpoint')]],
 Source('office-activation','Office installation and activation issues','https://support.microsoft.com/en-us/microsoft-365-activation-licensing/fixes-or-workarounds-for-recent-office-installation-or-activation-issues',parse_office_issues),
 Source('msrc','MSRC security CVRF · current and prior month','https://api.msrc.microsoft.com/cvrf/v3.0/updates',None,True),
 *[Source('framework-'+v.lower(),f'.NET Framework cumulative packages · Windows 11 {v}',url,parse_framework_catalog) for v,url in FRAMEWORK_CATALOG_URLS.items()],
 Source('dotnet','.NET supported release metadata','https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json',parse_dotnet,True),
 Source('defender','Microsoft Defender security intelligence','https://www.microsoft.com/en-us/wdsi/defenderupdates',parse_defender),
 Source('intune','Microsoft Intune public service release notes','https://learn.microsoft.com/en-us/intune/whats-new/',parse_intune)
]
def run_source(src,now):
    try:
        out=collect_msrc(src.id,src.url,now) if src.parser is None else src.parser(src.id,src.url,fetch(src.url,src.as_json),now)
        unique={}
        for r in out:
            if r['id'] in unique and unique[r['id']]!=r:raise ValueError('Conflicting duplicate provider key')
            unique[r['id']]=r
        return src,list(unique.values()),''
    except Exception as e:
        return src,[],f'{type(e).__name__}: {str(e)[:200]}'
def timestamp(now):return now.astimezone(dt.timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')
MSRC_DETAIL_FIELDS={'affected_products','exploitation','cvss_scores','revision_history','revision_count','msrc_remediations','detail_document','detail_selection'}
EPHEMERAL={'first_seen','last_seen','change','last_changed_at','observed_in_latest','source_status','detail_selection'}
def content(r):return {k:v for k,v in r.items() if k not in EPHEMERAL}
def retain_framework_detail(current, before):
    # Catalog source may succeed while optional Support/Learn enrichment fails.
    # Preserve last independently verified evidence as explicitly historical, never
    # as fresh current detail or current applicability/restart guidance.
    if not before or current.get('category')!='Framework cumulative update' or current.get('kb')!=before.get('kb') or current.get('version')!=before.get('version'):
        return current
    if current.get('support_url') and current.get('released_at'):
        return current
    prior=before.get('prior_verified_detail')
    if before.get('support_url') or (not prior and before.get('release_note_url')):
        prior={k:before.get(k) for k in ('released_at','support_url','release_note_url','restart','cves','detail_status') if before.get(k)}
        prior['observed_at']=before.get('last_seen','')
    if prior:
        return dict(current,prior_verified_detail=prior)
    return current

def merge(previous,results,now):
    stamp=timestamp(now);day=now.astimezone(ET).date().isoformat();old_day=previous.get('date');baseline=not previous or bool(old_day==day and previous.get('baseline'))
    old={r['id']:r for r in previous.get('records',[])}
    prior_sources={r['id']:r for r in previous.get('sources',[])}
    records={i:dict(v,change=v.get('change','unchanged') if old_day==day else 'unchanged',observed_in_latest=False) for i,v in old.items()}
    sources=[]
    for src,out,error in results:
        prior=prior_sources.get(src.id,{})
        initial_date=prior.get('initial_collection_date','')
        if not error and not prior.get('last_success_at') and not initial_date:
            initial_date=day
        source_meta={'initial_collection_date':initial_date} if initial_date else {}
        detail_initial=prior.get('detail_initial_collection_date','')
        if not error and not detail_initial and src.id=='msrc' and any(r.get('detail_selection') for r in out):
            detail_initial=day
        if detail_initial:source_meta['detail_initial_collection_date']=detail_initial
        if error:
            sources.append({'id':src.id,'name':src.name,'url':src.url,'status':'error','checked_at':stamp,'last_success_at':prior.get('last_success_at',''),'error':error,'record_count':sum(r['source_id']==src.id for r in records.values()),**source_meta})
            continue
        sources.append({'id':src.id,'name':src.name,'url':src.url,'status':'ok','checked_at':stamp,'last_success_at':stamp,'error':'','record_count':len(out),**source_meta})
        for r in out:
            before=old.get(r['id'])
            r=retain_framework_detail(r,before)
            change='new' if before is None else 'revised' if content(before)!=content(r) else 'unchanged'
            if baseline or (initial_date==day and before is None):change='unchanged'
            # The first expansion of an already collected advisory index is a coverage baseline, not a newly issued CVE.
            if detail_initial==day and r.get('detail_selection') and (before is None or (not before.get('detail_selection') and {k:v for k,v in content(before).items() if k not in MSRC_DETAIL_FIELDS}=={k:v for k,v in content(r).items() if k not in MSRC_DETAIL_FIELDS})):
                change='unchanged'
            if old_day==day and before and not baseline:
                if before.get('change')=='new':change='new'
                elif before.get('change')=='revised' and change=='unchanged':change='revised'
            records[r['id']]=dict(r,change=change,first_seen=before.get('first_seen',stamp) if before else stamp,last_seen=stamp,observed_in_latest=True,last_changed_at=stamp if before is None or content(before)!=content(r) else before.get('last_changed_at',stamp))
    # No deletion => missing provider row is NEVER a resolution. Archive captures daily knowledge.
    by_source={r['id']:r['status'] for r in sources}
    for r in records.values():r['source_status']=by_source.get(r['source_id'],'error')
    ordered=sorted(records.values(),key=lambda r:(r.get('updated_at') or r.get('released_at') or r.get('last_seen','')[:10],r['id']),reverse=True)
    success=sum(r['status']=='ok' for r in sources)
    changes=[r['id'] for r in ordered if r['change'] in {'new','revised'}]
    return {'schema_version':VERSION,'generated_at':stamp,'date':day,'baseline':baseline,'previous_generated_at':previous.get('previous_generated_at') if old_day==day else previous.get('generated_at'),'coverage':{'successful':success,'total':len(sources),'failed':len(sources)-success},'sources':sources,'records':ordered,'changes':changes}
def load_json(path,default):
    if not path.exists():return default
    return json.loads(path.read_text(encoding='utf-8'))
def atomic_json(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile('w',encoding='utf-8',dir=path.parent,delete=False) as tmp:
        json.dump(obj,tmp,ensure_ascii=False,separators=(',',':'));tmp.write('\n');temp=Path(tmp.name)
    temp.replace(path)
def persist(data_dir,result):
    index_path=data_dir/'index.json'
    index=load_json(index_path,{'dates':[]})
    dates={x['date']:x for x in index['dates']}
    day=result['date'];archive_path=data_dir/'archive'/f'{day}.json'
    dates[day]={'date':day,'path':f'archive/{day}.json','generated_at':result['generated_at'],'changes':len(result['changes'])}
    atomic_json(archive_path,result)
    atomic_json(index_path,{'dates':sorted(dates.values(),key=lambda x:x['date'],reverse=True)})
    atomic_json(data_dir/'latest.json',result)
def main():
    p=argparse.ArgumentParser();p.add_argument('--data-dir',type=Path,default=ROOT/'docs/data');args=p.parse_args()
    previous=load_json(args.data_dir/'latest.json',{})
    if previous and previous.get('schema_version')!=VERSION:raise ValueError('Unsupported prior schema; refuse overwrite')
    now=dt.datetime.now(dt.timezone.utc);day=now.astimezone(ET).date()
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(lambda s:run_source(s,day),SOURCES))
    result=merge(previous,results,now)
    persist(args.data_dir,result)
    print(json.dumps({'date':result['date'],'coverage':result['coverage'],'records':len(result['records']),'changes':len(result['changes']),'errors':[{'id':s['id'],'error':s['error']} for s in result['sources'] if s['status']=='error']},indent=2))
    return 0
if __name__=='__main__':sys.exit(main())
