"""Supplemental Microsoft Support hotpatch OOB/standalone history adapter.

The Learn hotpatch calendar does not enumerate every off-cycle or standalone
package. Microsoft Support's Windows hotpatch history includes individual
dated links with KBs and builds. Only Windows client hotpatch OOB and standalone
PowerShell security records are accepted here, avoiding duplicate calendar
entries and the adjacent Windows Server navigation. The linked KB, not this
index, is authoritative for prerequisites, restart and supersedence.
"""
import re
from urllib.parse import urlsplit

HOTPATCH_SUPPORT_URL = "https://support.microsoft.com/en-us/servicing/os/hotpatch/windows-11/2026/release-notes-for-hotpatch-updates-on-windows-11-enterprise-version-26h2"


def parse_hotpatch_support(s, base, markup, now):
    try:
        from . import collect as C
    except ImportError:
        import collect as C
    root = C.Tree(markup).root
    results = {}
    identified = 0
    for anchor in root.walk({"a"}):
        if "learnRenderLeftNavLink" not in anchor.get("class", "").split():
            continue
        title = anchor.text()
        # URL verification also excludes server records that reuse 26100 builds.
        href = C.safe_href(base, anchor.get("href", ""))
        path = urlsplit(href).path.lower()
        if "/servicing/os/hotpatch/windows-11/" not in path:
            continue
        kb = C.first(C.KB, title).upper()
        date = C.iso_date(title)
        builds = C.BUILD.findall(title)
        if not kb or not date or not builds:
            continue
        identified += 1
        if not C.recent(date, now, 125):
            continue
        lower_title = title.lower()
        standalone = "security update for windows powershell" in lower_title or "standalone-cbs-hotpatch" in path
        oob = "hotpatch" in lower_title and "out-of-band" in lower_title
        if not (standalone or oob):
            continue
        for build in set(builds):
            version = C.VERSIONS.get(build.split(".")[0])
            if not version:
                continue
            if standalone:
                category = "Hotpatch"
                typ = "Standalone security update"
                summary = "Microsoft hotpatch release history lists a separate Windows PowerShell security package. Check the individual KB for required prior hotpatch, applicability and conditional restart information."
            else:
                category = "Out-of-band"
                typ = "Hotpatch out-of-band"
                summary = "Microsoft hotpatch release history lists an off-cycle update for this servicing path. Review its KB for prerequisite, deployment and restart details; distinguish from the standard cumulative OOB release."
            key=f"{version}|{kb}|{build}|{typ}"
            r=C.record(s,key,"Windows 11",category,f"Windows 11 {version} {typ} · {kb}",href,released_at=date,updated_at=date,kb=kb,build=build,version=version,status="Released",summary=summary,servicing_path="Hotpatch",update_type=typ,restart="Check KB",)
            results[r["id"]]=r
    # The history UI must actually contain dated KB and build links. Empty
    # supplemental results can be legitimate if no OOB/standalone in window.
    C.require(identified, "Microsoft Support dated Windows client hotpatch links")
    return list(results.values())
