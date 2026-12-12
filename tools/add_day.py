"""Check a day's crew position CSV and add it to the dashboard.

Usage:  python tools/add_day.py data/daily/2026-12-13.csv

It checks that every subtotal on the sheet adds up, prints anything that does
not, and adds the date to data/index.json so the dashboard shows it.
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUBTOTALS = {"cas_subtotal": "cas_", "trg_subtotal": "trg_", "nd_total": "nd_",
             "misc_subtotal": "misc_", "ol_subtotal": "ol_"}
TEXT = {"date", "crew_type", "lobby"}


def main(path: str) -> int:
    p = Path(path)
    rows = list(csv.DictReader(p.open(newline="", encoding="utf-8-sig")))
    template = (ROOT / "data" / "template.csv").read_text().strip().split(",")
    missing = [c for c in template if c not in rows[0]]
    if missing:
        print("Missing columns:", ", ".join(missing))
        return 1
    problems = []
    for r in rows:
        name = f"{r['crew_type']} {r['lobby']}"
        try:
            v = {k: float(x or 0) for k, x in r.items() if k not in TEXT}
        except ValueError as e:
            problems.append(f"{name}: not a number ({e})")
            continue
        for st, pre in SUBTOTALS.items():
            s = sum(x for k, x in v.items() if k.startswith(pre) and k not in SUBTOTALS)
            if s != v[st]:
                problems.append(f"{name}: {st} is {v[st]:g} but its items add to {s:g}")
    for ct in sorted({r["crew_type"] for r in rows}):
        lob = [r for r in rows if r["crew_type"] == ct and r["lobby"].upper() != "TOTAL"]
        tot = [r for r in rows if r["crew_type"] == ct and r["lobby"].upper() == "TOTAL"]
        if tot:
            for c in template[3:]:
                if c.startswith("rep_pct"):
                    continue
                s = sum(float(r[c] or 0) for r in lob)
                if s != float(tot[0][c] or 0):
                    problems.append(f"{ct} TOTAL: {c} is {tot[0][c]} but lobbies add to {s:g}")
    dates = {r["date"] for r in rows}
    if len(dates) != 1 or p.stem not in dates:
        problems.append(f"file name {p.name} should match the date column ({', '.join(sorted(dates))})")

    print("\n".join(problems) if problems else "All subtotals add up.")
    idx_path = ROOT / "data" / "index.json"
    idx = json.loads(idx_path.read_text())
    if p.stem not in idx["dates"]:
        idx["dates"] = sorted(idx["dates"] + [p.stem])
        idx_path.write_text(json.dumps(idx) + "\n")
        print(f"Added {p.stem} to data/index.json")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]) if len(sys.argv) == 2 else print(__doc__) or 2)
