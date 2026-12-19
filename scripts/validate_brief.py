"""Validate the optional AI commentary against the snapshot. Does not certify claims."""
from pathlib import Path
import argparse, json, sys
from datetime import datetime

def validate(brief, snapshot):
    if not isinstance(brief, dict) or brief.get("schema_version") != 1:
        raise ValueError("Invalid AI schema")
    if brief.get("snapshot_generated_at") != snapshot.get("generated_at"):
        raise ValueError("Commentary is not for this snapshot")
    if brief.get("status") not in ("ok", "partial"):
        raise ValueError("Invalid AI status")
    if snapshot.get("coverage",{}).get("failed",0) and brief["status"] != "partial":
        raise ValueError("Incomplete source coverage requires partial status")
    def valid_text(s, limit):
        return isinstance(s,str) and 0 < len(s.strip()) <= limit
    if not valid_text(brief.get("summary"), 1800):
        raise ValueError("Invalid summary")
    generated = brief.get("generated_at")
    if not isinstance(generated,str) or datetime.fromisoformat(generated.replace("Z","+00:00")).tzinfo is None:
        raise ValueError("Invalid generated_at timestamp")
    ids = {r["id"] for r in snapshot["records"]}
    bullets = brief.get("bullets")
    if not isinstance(bullets,list) or len(bullets)>12:
        raise ValueError("Invalid bullets")
    for b in bullets:
        if not isinstance(b,dict) or not valid_text(b.get("text"),1200):
            raise ValueError("Invalid bullet")
        refs = b.get("record_ids")
        if not isinstance(refs,list) or not refs or len(refs)>12 or any(not isinstance(r,str) or r not in ids for r in refs):
            raise ValueError("Unrecognized or missing record evidence")
    caveats = brief.get("caveats")
    if not isinstance(caveats,list) or len(caveats)>10 or any(not valid_text(c,500) for c in caveats):
        raise ValueError("Invalid caveats")
    return True

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--data", type=Path, default=Path("docs/data"))
    p.add_argument("--remove-invalid",action="store_true",help="Remove stale optional commentary from deployment working copy")
    args=p.parse_args()
    f=args.data/"ai.json"
    if not f.exists():
        print("No optional commentary; factual briefing unaffected.")
        return 0
    try:
        validate(json.loads(f.read_text()),json.loads((args.data/"latest.json").read_text()))
    except (OSError,ValueError,TypeError,KeyError) as e:
        print("Optional commentary not valid:", e, file=sys.stderr)
        if args.remove_invalid:
            f.unlink()
            return 0
        return 1
    print("Commentary structure and snapshot evidence references validated.")
    return 0

if __name__=="__main__":
    sys.exit(main())
