"""Convert the department's crew position PDF into a daily CSV.

Usage:  python tools/pdf_to_csv.py SHEET.pdf YYYY-MM-DD
        (YYYY-MM-DD is the position day: the day before the sheet arrives)

Needs `pdftotext` (poppler-utils). Writes data/daily/YYYY-MM-DD.csv; then run
tools/add_day.py on it to check totals and register the date.
"""
import csv
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main(pdf: str, date: str) -> int:
    cols = (ROOT / "data" / "template.csv").read_text().strip().split(",")
    n = len(cols) - 3
    text = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    # The KRJN label is printed over two lines ("KRJ" / "N").
    text = re.sub(r"KRJ\s*\n\s*N\s+", "KRJN ", text)
    rows, crew = [], None
    for line in text.splitlines():
        t = line.split()
        if len(t) < n:
            continue
        if t[0] == "TOTAL":
            lobby, nums = "TOTAL", t[1:]
        elif t[1] in ("LPG", "ALP"):
            lobby, crew, nums = t[0], t[1], t[2:]
        else:
            continue
        if len(nums) != n:
            print(f"Skipping {crew} {lobby}: expected {n} numbers, found {len(nums)}")
            continue
        rows.append([date, crew, lobby] + [x.rstrip("%") for x in nums])
    out = ROOT / "data" / "daily" / f"{date}.csv"
    with out.open("w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(cols)
        w.writerows(rows)
    print(f"Wrote {len(rows)} rows to {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]) if len(sys.argv) == 3 else print(__doc__) or 2)
