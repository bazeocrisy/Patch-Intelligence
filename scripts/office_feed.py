"""Official Office perpetual-version build histories and channel release-note fixes.

Independent sources are deliberately not joined by build number/date alone:
Microsoft 365 Apps channel fixes do not establish a perpetual Office fix.
No classification, CVE, restart requirement or local installation is inferred
from a build-history row. Uses the common collector's HTTPS/record primitives.
"""
from __future__ import annotations

import datetime as dt
import re

PERPETUAL = {'office-2021': '2021', 'office-2024': '2024'}
CHANNELS = {
    'office-fixes-current': 'Current Channel',
    'office-fixes-monthly': 'Monthly Enterprise Channel',
    'office-fixes-semiannual': 'Semi-Annual Enterprise Channel',
}
VERSION_BUILD = re.compile(r'^Version\s+(\d{4})\s*\(Build\s+(\d+\.\d+)\)$', re.I)
CHANNEL_VERSION_BUILD = re.compile(r'^Version\s+(\d{4})\s*\(Build\s+(\d+\.\d+)\)(?:\s*\((Rolled back)\))?$', re.I)
FIX = re.compile(r'^(?:we\s+(?:have\s+)?)?(?:fixed|resolved|addressed|corrected)\b', re.I)


def _collector():
    # Import after collect.py is loaded; works when invoked as a script or module.
    try:
        from . import collect as C
    except ImportError:
        import collect as C
    return C


def parse_perpetual_history(s, base, markup, now):
    """Read both named edition sections including nested Older versions tables."""
    C = _collector()
    edition = PERPETUAL[s]
    headings = {
        f'volume licensed versions of office ltsc {edition}': (
            'Office LTSC', f'Office LTSC {edition} Volume Licensed'),
        f'retail versions of office {edition}': (
            'Microsoft Office', f'Office {edition} Retail'),
    }
    current = None
    anchor = ''
    found = set()
    result = {}
    for node in C.document(markup).walk({'h2', 'table'}):
        if node.tag == 'h2':
            current = headings.get(node.text().casefold())
            anchor = node.get('id') if current else ''
            continue
        if not current:
            continue
        # A changed table schema is a failed check, not an apparent clean bill.
        C.require(C.head(node) == ['release date', 'version number'],
                  f'{current[1]} release date/version number table')
        count = 0
        for cells in C.rows(node)[1:]:
            C.require(len(cells) == 2, f'{current[1]} two-cell release row')
            raw_date, raw_build = [x.text() for x in cells]
            date = C.iso_date(raw_date)
            m = VERSION_BUILD.fullmatch(raw_build)
            C.require(date and m, f'{current[1]} dated version/build row')
            day = dt.date.fromisoformat(date)
            if day > now:
                continue
            count += 1
            version, build = m.groups()
            product, channel = current
            # Keep release date, version and build as published; not an assertion
            # of which fixes are included or the present product support status.
            url = C.safe_href(base, '#' + anchor) if anchor else base
            rec = C.record(
                s, f'{channel}|{version}|{build}|{date}', product, 'Office update',
                f'{channel} · Version {version} (Build {build})', url,
                released_at=date, version=version, build=build, status='Released',
                summary=(f'Microsoft’s {channel} build history lists this release. '
                         'Security/quality classification, individual fixes, restart and support '
                         'status must be verified separately; this is not installation evidence.'),
                channel=channel, edition=channel, evidence_kind='Office product build history',
            )
            result[rec['id']] = rec
        if count:
            found.add(current[1])
    C.require(found == {x[1] for x in headings.values()},
              f'Office {edition} volume and retail dated histories')
    return list(result.values())


def _source_date(markup, now, C):
    """Use Microsoft's article date, not today's year, for undated-year headings."""
    dates = []
    for node in C.Tree(markup).root.walk({'meta'}):
        if node.get('name').casefold() != 'ms.date':
            continue
        value = C.iso_date(node.get('content'))
        if value:
            dates.append(dt.date.fromisoformat(value))
    C.require(len(set(dates)) == 1 and dates[0] <= now,
              'Microsoft channel release notes ms.date article date')
    return dates[0]


def _heading_date(label, previous, C):
    """The notes list newest first and omit the year in release headings.

    Walk monotonically backwards from the official article date. This handles
    January/December rollover, and retains the original label/provenance in
    records. Explicit years are accepted if monotonic. No dates are synthesized
    from the product version's YYMM (a branch can be serviced in a later year).
    """
    monthday = re.fullmatch(r'(' + C.MONTH_RE + r')\s+(\d{1,2})(?:,?\s+(20\d{2}))?', label, re.I)
    C.require(monthday, 'Microsoft Office release heading month/day')
    month_name, day, year = monthday.groups()
    month = dt.datetime.strptime(month_name, '%B').month
    day = int(day)
    years = [int(year)] if year else [previous.year, previous.year - 1, previous.year - 2, previous.year - 3]
    candidates = []
    for y in years:
        try:
            date = dt.date(y, month, day)
        except ValueError:
            continue
        if date <= previous:
            candidates.append(date)
    C.require(candidates, 'ordered Microsoft Office release dates')
    return max(candidates)


def _excerpt(value,limit=18):
    """A short source excerpt; always link the authoritative full description."""
    words = value.split()
    return ' '.join(words[:limit]) + ('…' if len(words) > limit else '')


def parse_channel_fixes(s, base, markup, now):
    """Collect specific reported fixes; skip generic 'various fixes' and features.

    A successful page can legitimately have no specific fix statements during
    the retained window. The validated source must still have recent release
    headings and matching version/build rows. Source word changes produce a
    new observation, not a claim of a new regression/fix or removed old issue.
    """
    C = _collector()
    channel = CHANNELS[s]
    previous = _source_date(markup, now, C)
    section = None
    result = {}
    checked = 0
    cursor = previous
    for n in C.document(markup).walk({'h2', 'h3', 'h4', 'p', 'li'}):
        value = n.text()
        if n.tag == 'h2':
            if section and not section['build']:
                C.require(False, f'{channel} release section version/build')
            section = None
            heading = re.fullmatch(r'Version\s+(\d{4}):\s*(.+)', value, re.I)
            if not heading:
                if value.lower().startswith('version '):
                    C.require(False, f'{channel} release heading')
                continue
            version, label = heading.groups()
            date = _heading_date(label, cursor, C)
            cursor = date
            if not C.recent(date.isoformat(), now, 100):
                break
            section = {'version': version, 'date': date.isoformat(), 'label': label,
                       'anchor': n.get('id'), 'build': '', 'app': '', 'mode': 'unlabelled', 'rolled_back': False}
            continue
        if not section:
            continue
        if n.tag == 'p' and not section['build']:
            vb = CHANNEL_VERSION_BUILD.fullmatch(value)
            if vb:
                C.require(vb.group(1) == section['version'], f'{channel} release heading/build version match')
                section['build'] = vb.group(2)
                # A rolled-back build validates the source shape but does not
                # substantiate currently available fixes.
                section['rolled_back'] = bool(vb.group(3))
                checked += 1
            continue
        if n.tag in {'h3', 'h4'}:
            if value.casefold() in {'resolved issues','fixed issues','fixes','non-security updates','nonsecurity updates'}:
                section['mode'] = 'resolved'; section['app'] = ''
            elif value.casefold() in {'feature updates','new features','features','feature update','security updates'}:
                section['mode'] = 'other'; section['app'] = ''
            else:
                section['app'] = value
            continue
        if n.tag != 'li' or not section['build'] or section['rolled_back'] or section['mode'] == 'other' or not FIX.match(value):
            continue
        date, version, build = section['date'], section['version'], section['build']
        app = section['app'] or 'Application not specified'
        url = C.safe_href(base, '#' + section['anchor']) if section['anchor'] else base
        # A paragraph's text is the only provider identity for these statements.
        # Do not fabricate bug IDs or claim that disappearing rows are resolved.
        snippet = _excerpt(value)
        rec = C.record(
            s, f'{channel}|{version}|{build}|{date}|{app}|{value}',
            'Microsoft 365 Apps', 'Office fixed issue',
            f'{channel} · {app} · {snippet}', url,
            released_at=date, version=version, build=build, status='Fixed (release notes)',
            summary=(f'Microsoft lists a specific fix in {channel} Version {version} (Build {build}). '
                     'Only this channel release note is evidenced; do not transfer it to Office LTSC '
                     'or retail editions based on a matching build. Open the source for the full description.'),
            channel=channel, office_app=app, evidence_kind='Office channel fixed issue',
            reported_release_label=section['label'],
            release_date_provenance='Release heading; year resolved from Microsoft ms.date and descending release order',
        )
        result[rec['id']] = rec
    if section and not section['build']:
        C.require(False, f'{channel} release section version/build')
    C.require(checked, f'{channel} recent version/build release notes')
    return list(result.values())


OFFICE_FEEDS = [
    ('office-2024', 'Office LTSC 2024 and Office 2024 retail build history',
     'https://learn.microsoft.com/en-us/officeupdates/update-history-office-2024', parse_perpetual_history),
    ('office-2021', 'Office LTSC 2021 and Office 2021 retail build history',
     'https://learn.microsoft.com/en-us/officeupdates/update-history-office-2021', parse_perpetual_history),
    ('office-fixes-current', 'Microsoft 365 Apps Current Channel fixed issues',
     'https://learn.microsoft.com/en-us/officeupdates/current-channel', parse_channel_fixes),
    ('office-fixes-monthly', 'Microsoft 365 Apps Monthly Enterprise Channel fixed issues',
     'https://learn.microsoft.com/en-us/officeupdates/monthly-enterprise-channel', parse_channel_fixes),
    ('office-fixes-semiannual', 'Microsoft 365 Apps Semi-Annual Enterprise Channel fixed issues',
     'https://learn.microsoft.com/en-us/officeupdates/semi-annual-enterprise-channel', parse_channel_fixes),
]
