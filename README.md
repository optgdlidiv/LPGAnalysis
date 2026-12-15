# LPG / ALP lobby availability dashboard

A web page that shows how many loco pilots (LPG) and assistant loco pilots (ALP) each lobby can actually put on goods trains, and why the rest are unavailable. It is built from the daily lobby-wise crew position sheet.

Click a lobby tile to see its on-roll, unavailable and available staff and every reason on the sheet, grouped by section, each with its share shown. A link such as `?crew=ALP&lobby=DLI` opens that view directly.

In the lobby panel, a labelled bar chart shows the top five reasons on the selected date, and clicking any reason (in that chart or in the full list) opens its day-wise trend and a lobby-by-lobby comparison.

It shows:
- the division's on-roll strength, available crew, availability % and change from the day before
- each lobby's on-roll strength, split into available and each reason for non-availability, worst lobby first
- the top detailed reasons (leave, absent, coaching/SPL, LE/ECR, officiating, training types and so on)
- an availability trend by day, for the division and any one lobby
- a lobby × reason table
- data checks that flag where the sheet's printed totals do not match its own figures

Availability is OR minus casualty, training, non-drafted, miscellaneous and crew working at other lobbies. Crew working at other lobbies are always counted as unavailable and are also listed in their own table. (The ALP sheet itself leaves them out of its total, so its printed availability is higher.)

## LPG names (private)

The dashboard itself shows counts only. Names of available LPGs live in a private Google Sheet, shown by the viewer web app from the `cms-automation` repository (`apps_script/viewer.gs`), which opens only after Google sign-in with the owner's account. Once `VIEWER_URL` in `assets/lr.js` holds that web app's `/exec` URL, the "Available LPGs" table links every section and count to the matching name list, and buttons open or download (Excel CSV) the lobby's list or all lobbies. While `VIEWER_URL` is empty the links are hidden.

## Viewing it

Turn on GitHub Pages for this repository (Settings → Pages → Deploy from branch → `main`, folder `/`). The page will then be at `https://optgdlidiv.github.io/LPGAnalysis/`.

To view it on your own computer, run `python -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly from disk won't load the data.

## Adding a day's sheet

1. Date each file by the **position date**: the sheet that arrives each morning shows the previous day, so a sheet received on 13 Dec is `2026-12-12.csv`. Make `data/daily/YYYY-MM-DD.csv` with the same columns as `data/template.csv`. Put one row per crew type (LPG, ALP) per lobby, plus a `TOTAL` row for each crew type. Copy the most recent file and overwrite its numbers. The easiest source is the department's own Excel file. Photos can be transcribed if the Excel file isn't available.
   If the department sends the PDF, `python tools/pdf_to_csv.py SHEET.pdf YYYY-MM-DD` writes this file for you.
2. Run `python tools/add_day.py data/daily/YYYY-MM-DD.csv`. It checks that every subtotal adds up and adds the date to `data/index.json`.
3. Commit and push. The page picks up the new day.

## Column key

| Prefix | Sheet section |
|---|---|
| `ss`, `or`, `vac` | Sanctioned strength, on roll, vacancy |
| `cas_` | Casualty: leave, sick, absent, subtotal |
| `trg_` | Training: traffic CH, safety camp, DMU/EMU ref, AC refresher (CYZ/T-18/PCDM/P3 P4), NVT/PME, U/CLI/BTC/ACC/comp, L/handling/other, LR, ETC/GZB, DTC/TKD, pre coaching, subtotal |
| `nd_` | Non-drafted TLC/CC/misc: TLC/PRC SPM division, NDBH TLC PRC, CC GA lobby, ETC CYZ, Rly BD/other, total |
| `misc_` | Miscellaneous: tower wagon, ET duty, U/suspension, B/off enquiry, U/DPO, officiating, working in coaching + SPL trains, LE/ECR, BA +ve, subtotal |
| `ol_` | Working other lobby: DLI/NDLS, GHH, DEE, GZB, ANVT, ROK, TKD, SSB, MTC/LKO, KRJN, JIND, PNP, NZM, others, subtotal |
| `rep_` | Figures as printed on the sheet: total unavailable, % unavailable, available, availability %, % casualties |

## Notes on the 11 Dec 2026 data (first sheet)

This data was transcribed from photos. Every lobby's figures match the sheet's own subtotals. Points still to confirm with the issuing department:
- The lobby code between SSB and JHL is `JHI`, which is Jind (confirmed). The "working other lobby" column `JIND` is the same lobby.
- The LPG TOTAL row shows 319 unavailable and 826 available, which add to 1,145 against an OR of 1,143.
- The LPG GZB row leaves out its 2 crew "working other lobby", while the other LPG rows count them.
