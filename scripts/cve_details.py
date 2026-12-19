"""Bounded, provenance-preserving MSRC CVRF research details.

The existing product/severity index remains complete within the monthly collection
scope. This supplement reuses the same CVRF document, selects at most 96 individual
product/advisory rows per collection and does not reinterpret missing evidence.

Microsoft's API tooling documents CVRF threat type 1 (exploit status), type 2
remediation (KB), product associations, and CVSS score sets:
https://github.com/microsoft/MSRC-Microsoft-Security-Updates-API
https://www.microsoft.com/en-us/msrc/exploitability-index
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date
from html.parser import HTMLParser
import json
import math
import re
from urllib.parse import urlsplit

DETAIL_LIMIT = 96
CVE_RE = re.compile(r"CVE-\d{4}-\d{4,}", re.I)
KB_RE = re.compile(r"\bKB\d{6,8}\b", re.I)
BUILD_RE = re.compile(r"\d+(?:\.\d+){1,4}")
EXP_FIELDS = {
    "publicly disclosed": "publicly_disclosed",
    "exploited": "exploited",
    "latest software release": "latest_software_release",
    "older software release": "older_software_release",
}


class _Plain(HTMLParser):
    """Render source HTML as bounded plain text only, never active markup."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.ignored = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.ignored += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style"} and self.ignored:
            self.ignored -= 1

    def handle_data(self, text):
        if not self.ignored:
            self.parts.append(text)


def _value(v):
    return v.get("Value", "") if isinstance(v, dict) else v


def _text(v, bound=240):
    v = _value(v)
    if not isinstance(v, str):
        return ""
    return " ".join(v.split())[:bound]


def _plain(v, bound=500):
    s = _value(v)
    if not isinstance(s, str):
        return ""
    parser = _Plain()
    parser.feed(s[:32000])
    parser.close()
    return _text(" ".join(parser.parts), bound)


def _list(v):
    return v if isinstance(v, list) else []


def _dict(v):
    return v if isinstance(v, dict) else {}


def _ids(v):
    return {i for i in _list(v) if isinstance(i, str) and i}


def _day(v):
    v = _text(v, 40)[:10]
    try:
        return date.fromisoformat(v).isoformat() if v.startswith("20") else ""
    except ValueError:
        return ""


def _official(url):
    if not isinstance(url, str) or len(url) > 2000:
        return ""
    try:
        p = urlsplit(url)
        host = p.hostname or ""
        if p.scheme != "https" or p.username or p.password or p.port not in (None, 443):
            return ""
        if host == "microsoft.com" or host.endswith(".microsoft.com") or host == "aka.ms":
            return url
    except ValueError:
        pass
    return ""


def _unique(rows):
    # Sort canonical serialization to keep fingerprints stable even when API array
    # order changes. No provider string is ever executed or inserted as HTML.
    result = {json.dumps(r, sort_keys=True, ensure_ascii=False): r for r in rows}
    return [result[k] for k in sorted(result)]


def _products(tree):
    products = {}

    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get("ProductID"), str) and isinstance(node.get("Value"), str):
                products[node["ProductID"]] = _text(node["Value"], 300)
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)
    walk(tree)
    return products


def _names(ids, products):
    return sorted({products[i] for i in ids if products.get(i)})[:100]


def _scope(entry, matched, products, *, allow_global=False):
    if "ProductID" in entry and not isinstance(entry["ProductID"], list):
        return None  # malformed is not global
    explicit = _ids(entry.get("ProductID"))
    if explicit:
        found = explicit.intersection(matched)
        return {"scope": "Product-specific", "products": _names(found, products)} if found else None
    # CVRF may instead express scope by GroupID. Without group resolution it
    # cannot be applied to every product. Empty/malformed ID values are not proof.
    if allow_global and not entry.get("GroupID") and not entry.get("ProductID"):
        return {"scope": "CVE-wide", "products": []}
    return None


def _exploitation(vulnerability, matched, products):
    out = []
    for item in _list(vulnerability.get("Threats")):
        item = _dict(item)
        if item.get("Type") != 1:
            continue
        scope = _scope(item, matched, products, allow_global=True)
        if scope is None:
            continue
        fields = {}
        for part in _text(item.get("Description"), 1800).split(";"):
            label, sep, value = part.partition(":")
            key = EXP_FIELDS.get(label.strip().casefold())
            value = value.strip()
            if sep and key and value:
                fields[key] = value[:160]
        if fields:
            out.append(dict(scope, **fields))
    return _unique(out)


def _scores(vulnerability, matched, products):
    out = []
    for item in _list(vulnerability.get("CVSSScoreSets")):
        item = _dict(item)
        scope = _scope(item, matched, products, allow_global=True)
        if scope is None:
            continue
        fields = {}
        value = item.get("BaseScore")
        if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and 0 <= value <= 10:
            fields["base_score"] = value
        vector = _text(item.get("Vector"), 300)
        if vector and re.fullmatch(r"[A-Za-z0-9:./_()\-]+", vector):
            fields["vector"] = vector
        # A populated numeric field can be an API default; honor the explicit flag.
        value = item.get("TemporalScore")
        if item.get("IsTemporalScoreFieldSpecified") is True and isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and 0 <= value <= 10:
            fields["temporal_score"] = value
        if fields:
            out.append(dict(scope, **fields))
    return _unique(out)


def _revisions(vulnerability):
    values = []
    for entry in _list(vulnerability.get("RevisionHistory")):
        entry = _dict(entry)
        number = _text(entry.get("Number"), 40)
        day = _day(entry.get("Date"))
        description = _plain(entry.get("Description"), 420)
        if day and (number or description):
            values.append({"number": number, "date": day, "description": description})
    values = _unique(values)
    values.sort(key=lambda r: (r["date"], tuple(int(i) for i in re.findall(r"\d+", r["number"])[:5]), r["description"]), reverse=True)
    return values[:10], len(values)


def _remediations(vulnerability, matched, products):
    out = []
    for item in _list(vulnerability.get("Remediations")):
        item = _dict(item)
        scope = _scope(item, matched, products)  # never infer unscoped applicability
        if scope is None:
            continue
        code = item.get("Type")
        if not isinstance(code, int) or isinstance(code, bool):
            continue
        description = _plain(item.get("Description"), 280)
        link = _official(item.get("URL"))
        result = dict(scope, type_code=code)
        if description:
            result["description"] = description
        if link:
            result["url"] = link
        # Type 2 is the documented KB remediation. Other codes are retained as
        # provider references (not inferred alternative packages).
        if code == 2:
            kb = "KB" + description if re.fullmatch(r"\d{6,8}", description) else KB_RE.search(description)
            if isinstance(kb, str):
                result["kb"] = kb
            elif kb:
                result["kb"] = kb.group(0).upper()
        fixed = _text(item.get("FixedBuild"), 2000)
        if BUILD_RE.fullmatch(fixed):
            result["build"] = fixed
        elif _official(fixed):
            result["build_reference"] = fixed
        elif fixed and not re.match(r"(?i)^[a-z][a-z0-9+.-]*:", fixed):
            # Framework can list several exact component builds in one field.
            # Preserve the provider text, not a fabricated single OS build.
            result["fixed_build_text"] = fixed
        subtype = _text(item.get("SubType"), 100)
        restart = _text(item.get("RestartRequired"), 160)
        if subtype:
            result["update_type"] = subtype
        if restart:
            result["restart"] = restart
        # Do not publish a meaningless empty entry as a remediation.
        if len(result) > 3:
            out.append(result)
    return _unique(out)


def enrich_msrc_records(payload, records, product_group):
    """Return record copies for detail selection; original index inputs unchanged.

    product_group(name) is the caller's existing CVRF scope classifier.
    No network requests and no changes to record identity, dates, or baseline fields.
    """
    products = _products(payload.get("ProductTree", {}))
    groups = {pid: product_group(name) for pid, name in products.items()}
    vulns = defaultdict(list)
    for item in _list(payload.get("Vulnerability")):
        item = _dict(item)
        cve = _text(item.get("CVE")).upper()
        if CVE_RE.fullmatch(cve):
            vulns[cve].append(item)
    tracking = _dict(payload.get("DocumentTracking"))
    document = _text(_dict(tracking.get("Identification")).get("ID"), 40)
    result = []
    for record in records:
        row = dict(record)
        cves = _list(record.get("cves"))
        if len(cves) != 1 or not isinstance(cves[0], str) or len(vulns[cves[0].upper()]) != 1:
            result.append(row)  # no guessing among duplicate CVE entries
            continue
        vuln = vulns[cves[0].upper()][0]
        matched_ids = set()
        statuses = defaultdict(set)
        for entry in _list(vuln.get("ProductStatuses")):
            entry = _dict(entry)
            for pid in _ids(entry.get("ProductID")):
                matched_ids.add(pid)
                code = entry.get("Type")
                if isinstance(code, int) and not isinstance(code, bool):
                    statuses[pid].add(code)
        for entry in _list(vuln.get("Remediations")):
            matched_ids.update(_ids(_dict(entry).get("ProductID")))
        matched = {pid for pid in matched_ids if groups.get(pid) == (row.get("product"), row.get("version", ""))}
        if not matched:
            result.append(row)
            continue
        row["affected_products"] = [
            {"name": products[pid], "product_id": pid, "status_codes": sorted(statuses[pid])}
            for pid in sorted(matched) if products.get(pid)
        ]
        row["exploitation"] = _exploitation(vuln, matched, products)
        row["cvss_scores"] = _scores(vuln, matched, products)
        row["revision_history"], row["revision_count"] = _revisions(vuln)
        row["msrc_remediations"] = _remediations(vuln, matched, products)
        if re.fullmatch(r"20\d\d-[A-Za-z]{3}", document):
            row["detail_document"] = document
        result.append(row)
    return result


def _evidence_priority(row):
    exploitation = _list(row.get("exploitation"))
    if any(_text(e.get("exploited")).casefold() == "yes" for e in exploitation):
        return 0, "Microsoft reports exploited (see scope)"
    if any(_text(e.get("publicly_disclosed")).casefold() == "yes" for e in exploitation):
        return 1, "Microsoft reports publicly disclosed (see scope)"
    if "critical" in _text(row.get("severity")).casefold():
        return 2, "Microsoft Critical severity"
    if any(_text(e.get("latest_software_release")).casefold() == "exploitation more likely" for e in exploitation):
        return 3, "Microsoft exploitability assessment: more likely"
    return 4, "Product coverage / source revision recency"


def select_msrc_details(records, limit=DETAIL_LIMIT):
    """Deterministic, bounded product-balanced selection. Index remains complete.

    Confirmed exploited / publicly disclosed are prioritized regardless of product.
    Remaining capacity rotates through exact product/version buckets by evidence
    priority then latest source revision. A large flagged set can exceed the cap;
    index and official per-CVE links remain the authoritative lookup for omitted rows.
    """
    if not isinstance(limit, int) or isinstance(limit, bool) or not (1 <= limit <= 100):
        raise ValueError("MSRC detail limit must be between 1 and 100")
    eligible = [r for r in records if _list(r.get("affected_products")) and isinstance(r.get("id"), str)]
    eligible.sort(key=lambda r: (r.get("updated_at", ""), r["id"]), reverse=True)
    eligible.sort(key=lambda r: _evidence_priority(r)[0])
    # Keep first (most recent) copy of each record ID if input contains duplicates.
    unique = {}
    for r in eligible:
        unique.setdefault(r["id"], r)
    ranked = list(unique.values())
    selected = [r for r in ranked if _evidence_priority(r)[0] <= 1][:limit]
    if len(selected) < limit:
        buckets = defaultdict(list)
        for r in ranked:
            if _evidence_priority(r)[0] >= 2:
                buckets[(r.get("product", ""), r.get("version", ""))].append(r)
        order = sorted(buckets)
        # Rotate until exhausted, reserving an opportunity for every product.
        for i in range(max((len(b) for b in buckets.values()), default=0)):
            for group in order:
                if i < len(buckets[group]):
                    selected.append(buckets[group][i])
                    if len(selected) >= limit:
                        break
            if len(selected) >= limit:
                break
    return [dict(r, detail_selection=_evidence_priority(r)[1]) for r in selected]
