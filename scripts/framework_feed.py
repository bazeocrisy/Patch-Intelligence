"""Discover recent Windows 11 .NET Framework cumulative packages from Microsoft's
Update Catalog; enrich only with a matching Microsoft Support KB article.

Catalog timestamps are *last updated*, never assumed to be release dates.
The first results page is accepted for our 125-day window only if it contains
all rows or its oldest row predates the window. The Catalog distinguishes
architecture-specific packages, which are grouped by Windows version and KB.
"""
from __future__ import annotations

import concurrent.futures
import datetime as dt
import re
import threading
from urllib.parse import urljoin, urlsplit

FRAMEWORK_CATALOG_URLS = {
    v: f'https://www.catalog.update.microsoft.com/Search.aspx?q=NET+Framework+windows+11+{v}'
    for v in ('24H2', '25H2', '26H2')
}
FRAMEWORK_RELEASE_INDEX = 'https://learn.microsoft.com/en-us/dotnet/framework/release-notes/release-notes'
CATALOG_DETAIL = 'https://www.catalog.update.microsoft.com/ScopedViewInline.aspx?updateid='
WINDOW_DAYS = 125
MAX_ENRICHMENT_PER_SOURCE = 12
GUID = r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'
TITLE = re.compile(
    r'^(20\d\d-(?:0[1-9]|1[0-2]))\s+Cumulative\s+Update'
    r'(?:\s+(Preview|Out[- ]of[- ]band))?\s+for\s+\.NET\s+Framework\s+'
    r'([0-9.]+(?:\s*,\s*[0-9.]+|\s+and\s+[0-9.]+)*)\s+for\s+'
    r'Windows\s+11,?\s+version\s+(24H2|25H2|26H2)\s+for\s+'
    r'(x64|arm64)(?:[- ]based Systems)?\s+\((KB\d{6,8})\)\s*$', re.I
)
PAGINATION = re.compile(r'Updates:\s*(\d+)\s*-\s*(\d+)\s+of\s+(\d+)\s*\(page\s*(\d+)\s+of\s+(\d+)\)', re.I)
RELEASE_LABEL = re.compile(r'Release\s+date\s*:\s*([A-Za-z]+\s+\d{1,2},?\s+20\d\d)', re.I)
CLIENT_SCOPE = re.compile(r'\bWindows\s+11,?\s+(?:versions?\s+)?(\d{2}H[12](?:(?:\s*,\s*|\s+and\s+)\d{2}H[12])*)', re.I)

# A process-local cache of futures allows concurrent OS-specific collectors to
# share the very same KB request. Failures are retried in the next collector
# invocation; nothing is persisted or mistaken for verified evidence.
_cache_lock = threading.Lock()
_kb_cache = {}
_kb_pool = None

def _collector():
    try:
        from . import collect as c
    except ImportError:
        import collect as c
    return c

def _kb_url(kb):
    return 'https://support.microsoft.com/help/' + kb[2:]

def _cached_fetch(url):
    global _kb_pool
    with _cache_lock:
        if _kb_pool is None:
            _kb_pool = concurrent.futures.ThreadPoolExecutor(max_workers=4, thread_name_prefix='framework-support')
        if url not in _kb_cache:
            _kb_cache[url] = _kb_pool.submit(_collector().fetch, url)
        return _kb_cache[url]

def _kb_html(kb):
    return _cached_fetch(_kb_url(kb))

def _date(value):
    try:
        return dt.datetime.strptime(value, '%m/%d/%Y').date()
    except ValueError:
        raise ValueError('Unexpected Catalog Last Updated date') from None

def _versions_in_heading(heading):
    return {v.upper() for match in CLIENT_SCOPE.finditer(heading) for v in re.findall(r'\d{2}H[12]', match.group(1),re.I)}

def _section(doc, heading):
    """Read only direct paragraphs or lists inside an exact named KB section."""
    active = False
    result = []
    for n in doc.walk({'h2','h3','h4','p','ul','ol'}):
        if n.tag == 'h2':
            if active:
                break
            active = n.text().strip().lower() == heading
            continue
        if active:
            result.append(n.text())
    return ' '.join(result)

def parse_framework_support(kb, version, markup, now):
    """Return scoped, explicit KB facts. A matching KB heading without an exact
    Windows 11 version match is not a basis for transferring its facts."""
    c = _collector()
    doc = c.document(markup)
    title_node = next(doc.walk({'h1'}),None)
    title = title_node.text() if title_node else ''
    if c.first(c.KB,title).upper() != kb or '.net framework' not in title.lower():
        raise ValueError('Support article did not match the Catalog KB')
    if version not in _versions_in_heading(title):
        return {'detail_status':'Support article does not confirm this OS version'}
    date_match = RELEASE_LABEL.search(doc.text())
    released = c.iso_date(date_match.group(1)) if date_match else ''
    if released:
        if not c.recent(released,now,3650):
            released = ''
    summary = _section(doc, 'summary')
    restart = _section(doc,'restart requirement').lower()
    restart_text = 'Check KB'
    if re.search(r'(?:must|required to)\s+restart[^.]+if (?:any )?affected files',restart) or ('restart' in restart and 'if any affected files' in restart):
        restart_text = 'Required if affected files are in use'
    elif re.search(r'(?:do not|don.t|not required to|need not)\s+(?:have to\s+)?restart',restart):
        restart_text = 'Not required; check KB'
    elif re.search(r'\bmust restart\b',restart) and 'if ' not in restart and 'unless ' not in restart:
        restart_text = 'Required'
    # Only CVEs in the actual Summary section (never those in unrelated navigation
    # or issue references). A preview that explicitly reports no new security
    # fixes must not be treated as introducing older cumulative CVEs.
    no_new_security = bool(re.search(r'no new security improvements',summary,re.I))
    cves = [] if no_new_security else sorted(set(x.upper() for x in c.CVE.findall(summary)))
    return dict(detail_status='Support article matched this OS version' if released else 'Support article matched; release date not confirmed',
                released_at=released,restart=restart_text,cves=cves,no_new_security=no_new_security,
                support_url=_kb_url(kb))

def parse_learn_release_links(markup,month,now):
    """Discover dated official release articles within the catalog item's month."""
    c=_collector()
    docs=c.document(markup)
    results={}
    for li in docs.walk({'li'}):
        date=c.iso_date(li.text())
        if not date or not date.startswith(month) or not c.recent(date,now,WINDOW_DAYS):
            continue
        for a in li.walk({'a'}):
            if not re.search(r'cumulative update|security and quality rollup',a.text(),re.I):
                continue
            url=urljoin(FRAMEWORK_RELEASE_INDEX,a.get('href'))
            p=urlsplit(url)
            if p.hostname!='learn.microsoft.com' or not re.fullmatch(r'/en-us/dotnet/framework/release-notes/20\d{2}/[a-z0-9-]+',p.path) or p.query or p.fragment:
                continue
            results[c.safe_url(url)]=date
    return sorted(results.items(),key=lambda x:x[1],reverse=True)[:4]

def parse_learn_release(kb,version,url,expected_date,markup):
    """The release note's exact product and KB row can confirm release date
    without claiming that a differently scoped Support article applies."""
    c=_collector()
    doc=c.document(markup)
    date=''
    for p in doc.walk({'p'}):
        if re.match(r'^Released\s+',p.text(),re.I):
            date=c.iso_date(p.text())
            break
    if not date or date!=expected_date:
        return {}
    for t in doc.walk({'table'}):
        h=c.head(t)
        if len(h)<2 or h[0]!='product version' or not ('cumulative update' in h[1] or 'security and quality rollup' in h[1]):
            continue
        active=False
        for cells in c.rows(t)[1:]:
            if len(cells)<2:continue
            a,b=cells[:2]
            label=a.text()
            if not label.lower().startswith('.net framework'):
                active=version in _versions_in_heading(label)
                continue
            if not active:continue
            for link in b.walk({'a'}):
                href=urlsplit(link.get('href'))
                if href.scheme=='https' and href.hostname=='support.microsoft.com' and href.path in (f'/kb/{kb[2:]}',f'/help/{kb[2:]}') and link.text() in (kb[2:],kb):
                    return dict(released_at=date,detail_status='Learn release table matched OS and KB; Support applicability not verified',
                                release_note_url=c.safe_url(url),
                                learn_framework_versions=label.removeprefix('.NET Framework').strip())
    return {}

def _learn_facts(kb,version,month,now):
    try:
        index=_cached_fetch(FRAMEWORK_RELEASE_INDEX).result()
        links=parse_learn_release_links(index,month,now)
        futures=[(url,date,_cached_fetch(url)) for url,date in links]
        for url,date,future in futures:
            try:
                facts=parse_learn_release(kb,version,url,date,future.result())
                if facts:return facts
            except Exception:
                continue
    except Exception:
        pass
    return {}

def parse_framework_catalog(s,base,markup,now):
    c = _collector()
    version = s.removeprefix('framework-').upper()
    c.require(version in FRAMEWORK_CATALOG_URLS and base==FRAMEWORK_CATALOG_URLS[version], 'configured Framework Catalog version')
    root = c.Tree(markup).root
    candidates = [t for t in root.walk({'table'}) if t.get('id')=='ctl00_catalogBody_updateMatches']
    c.require(len(candidates)==1, 'Microsoft Update Catalog result table')
    table = candidates[0]
    c.require(c.head(table)[:6] == ['','title','products','classification','last updated','version'], 'Framework Catalog table columns')
    pages = PAGINATION.search(root.text())
    c.require(pages, 'Framework Catalog result count')
    start, end, total, page, total_pages = map(int,pages.groups())
    body = c.rows(table)[1:]
    c.require(start==1 and page==1 and 0<end<=total and len(body)==end and total_pages>=1,
              'Framework Catalog first-page result count')
    cutoff = now-dt.timedelta(days=WINDOW_DAYS)
    seen_dates = []
    items = {}
    matched = 0
    for cells in body:
        c.require(len(cells)>=6, 'Framework Catalog result cells')
        title,product,classification,update = (x.text() for x in cells[1:5])
        updated = _date(update)
        seen_dates.append(updated)
        m = TITLE.fullmatch(title)
        if not m:
            # Do not silently mark a changed schema as a successful no-release
            # check. Exclude other products, but fail if our intended package
            # family is present with a changed title or unsupported architecture.
            if 'cumulative update' in title.lower() and '.net framework' in title.lower() and 'windows 11' in title.lower() and version.lower() in title.lower():
                raise ValueError('Unexpected Framework package title')
            continue
        month,kind,framework,v,arch,kb = m.groups()
        if v.upper()!=version or product.casefold()!='windows 11':
            continue
        matched += 1
        c.require(classification in {'Security Updates','Updates','Update Rollups','Critical Updates'}, 'Framework Catalog classification')
        # Future LastUpdated is not an observed release; skip it rather than
        # assigning a synthetic date. Need at least one real matching record overall.
        if updated<cutoff or updated>now:
            continue
        a = next(cells[1].walk({'a'}),None)
        guid = a.get('id').removesuffix('_link') if a else ''
        guid_click = re.fullmatch(r'goToDetails\(["\']('+GUID+r')["\']\);?',a.get('onclick')) if a else None
        c.require(re.fullmatch(GUID,guid) and guid_click and guid.lower()==guid_click.group(1).lower(), 'Framework Catalog package identity')
        kb=kb.upper()
        catalog_url=CATALOG_DETAIL+guid.lower()
        row=dict(architecture=arch.lower(),url=c.safe_url(catalog_url),updated_at=updated.isoformat(),
                 reported_month=month,classification=classification,framework_versions=framework,
                 preview=bool(kind and kind.lower()=='preview'),out_of_band=bool(kind and 'band' in kind.lower()))
        bucket=items.setdefault(kb,{})
        if guid.lower() in bucket and row!=bucket[guid.lower()]:
            raise ValueError('Conflicting duplicate Catalog package')
        bucket[guid.lower()]=row
    c.require(matched, 'Windows version-specific Framework packages')
    c.require(seen_dates==sorted(seen_dates,reverse=True), 'Framework Catalog newest-first order')
    if end<total:
        c.require(min(seen_dates)<cutoff,'Framework recent results continue onto an uninspected page')
    if not items:
        # All recognized rows are older than the collection window; no current
        # release is a legitimate successful observation if the schema is intact.
        return []
    # Bound optional enrichment. Network errors preserve verified Catalog-only
    # facts; explicit detail_status distinguishes them from matched Support facts.
    ordered=sorted(items, key=lambda kb:max(x['updated_at'] for x in items[kb].values()),reverse=True)
    futures = {kb: _kb_html(kb) for kb in ordered[:MAX_ENRICHMENT_PER_SOURCE]}
    result=[]
    for kb in ordered:
        packages=sorted(items[kb].values(),key=lambda p:(p['architecture'],p['url']))
        arch=', '.join(sorted(set(p['architecture'] for p in packages)))
        month=max(p['reported_month'] for p in packages)
        latest=max(p['updated_at'] for p in packages)
        classifications=sorted(set(p['classification'] for p in packages))
        components='; '.join(sorted(set(p['framework_versions'] for p in packages)))
        if len(classifications)>1:
            update_type='Cumulative update (mixed Catalog classifications)'
        elif any(p['preview'] for p in packages):
            update_type='Cumulative update preview'
        elif classifications==['Security Updates']:
            update_type='Cumulative security update'
        elif any(p['out_of_band'] for p in packages):
            update_type='Out-of-band cumulative update'
        else:
            update_type='Cumulative update'
        detail={'detail_status':'Support enrichment not attempted (request limit)','restart':'Check KB','cves':[],'released_at':''}
        if kb in futures:
            try:
                detail.update(parse_framework_support(kb,version,futures[kb].result(),now))
            except Exception:
                detail['detail_status']='Support article not verified'
        if not detail.get('released_at'):
            detail.update(_learn_facts(kb,version,month,now))
        # The summary describes the package listing, not installed components or
        # individual security applicability. Preserve exact per-architecture details.
        summary=(f'Microsoft Update Catalog lists {kb} for Windows 11 {version} ({arch}); '
                 f'Catalog classification: {", ".join(classifications)}; Last Updated: {latest}. '
                 f'Framework components in Catalog title: {components}. '
                 f'{detail["detail_status"]}. Check prerequisites, component applicability and restart in the official KB.')
        if detail.get('no_new_security'):
            summary+=' The matching Microsoft KB reports no new security improvements in this release.'
        url=detail.get('support_url') or detail.get('release_note_url') or packages[0]['url']
        result.append(c.record(s,f'{version}|{kb}','.NET Framework','Framework cumulative update',
                               f'Windows 11 {version} .NET Framework {update_type} · {kb}',url,
                               released_at=detail['released_at'],updated_at=latest,kb=kb,version=version,
                               status='Catalog listed',summary=summary,cves=detail['cves'],update_type=update_type,
                               architecture=arch,framework_versions=components,reported_month=month,
                               catalog_last_updated=latest,catalog_packages=packages,catalog_classifications=classifications,
                               support_url=detail.get('support_url',''),release_note_url=detail.get('release_note_url',''),
                               learn_framework_versions=detail.get('learn_framework_versions',''),detail_status=detail['detail_status'],
                               restart=detail['restart'],release_notes_index=FRAMEWORK_RELEASE_INDEX))
    return result
