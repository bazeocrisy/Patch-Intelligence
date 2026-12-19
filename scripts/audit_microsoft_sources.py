"""Independent fixed-date audit of the initial December 2026 Microsoft snapshot."""
import json,sys
from pathlib import Path
p=Path(sys.argv[1] if len(sys.argv)>1 else "docs/data/latest.json")
d=json.loads(p.read_text())
rows=d["records"];fail=[]
checks=0
def check(ok,message):
 global checks
 checks+=1
 if not ok: fail.append(message)
# Microsoft Windows release information regular B and OOB, plus official hotpatch history.
for kb,rev,source in [
 ("KB5135566","10248","win-release"),("KB5143579","10251","win-release"),
 ("KB5143899","10253","win-release"),("KB5135659","10185","win-release"),
 ("KB5143587","10187","win-hotpatch-support"),("KB5143900","10188","win-hotpatch-support"),
 ("KB5144098","10191","win-hotpatch-support"),("KB5141820","10185","win-hotpatch-support"),
]:
 for prefix in ("26100","26200","26300"):
  b=prefix+"."+rev
  check(any(r.get("kb")==kb and r.get("build")==b and r.get("source_id")==source for r in rows),f"Missing historical {source} {kb}/{b}")
for ver in ["24h2","25h2","26h2"]:
 s="win-"+ver
 check(any(r.get("source_id")==s and "0x800f081f" in r.get("title","").lower() and "mitigat" in r.get("status","").lower() for r in rows),f"{ver}: missing KB5135566 known issue mitigated Dec18")
 check(any(r.get("source_id")==s and "bluetooth hands-free" in r.get("title","").lower() and "resolved" in r.get("status","").lower() and r.get("resolution_kb")=="KB5143899" for r in rows),f"{ver}: missing Bluetooth resolution KB5143899")
check(any(r.get("source_id")=="office-history" and r.get("build")=="20625.20232" and r.get("released_at")=="2026-12-15" for r in rows),"Missing Office Dec15 channel build 20625.20232")
check(any(r.get("source_id")=="office-outlook" and "sensitivity labels" in r.get("title","").lower() and "fixed" in r.get("status","").lower() for r in rows),"Missing Outlook Dec sensitivity-label fix")
print(f"Official-source snapshot checks: {checks-len(fail)}/{checks} pass")
for f in fail:print("FAIL:",f)
if fail:raise SystemExit(1)
