"""Verify the BudgetLens PH snapshot. No network or credentials required."""
from collections import defaultdict
from decimal import Decimal
from hashlib import sha256
from pathlib import Path
import csv
import json
import re

ROOT = Path(__file__).resolve().parent
BASE = "Eastern_Visayas_Farm_Roads_FY2026"
URL = "https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2026/VolumeIB/FMR.pdf"
HASH = "e1132994dd44eeb8cc7022df7f4b03cb120e359d7bacf98d3a65ecd44acb17c2"
COORDS = ("start_lat", "start_lon", "end_lat", "end_lon")
PDF = ROOT / "DBM-FMR-source.pdf"


def check(condition, message):
    if not condition:
        raise ValueError(message)


def pdf_check(rows):
    try:
        import pymupdf
    except ImportError:
        print("PDF text comparison skipped. Install PyMuPDF to include it.")
        return
    with pymupdf.open(PDF) as doc:
        total_checked = 0
        for page in range(75, 88):
            text = doc[page - 1].get_text()
            if page == 75:
                text = text.split("Region VIII - EASTERN VISAYAS", 1)[1]
                check("4,397,265,000" in text, "Unexpected Region VIII subtotal")
            if page == 87:
                text = text.split("Region IX", 1)[0]
            blocks = text.split("START:")[1:]
            selected = [row for row in rows if int(row["pdf_page"]) == page]
            check(len(blocks) == len(selected), f"Item count on page {page}")
            for number, (block, row) in enumerate(zip(blocks, selected), 1):
                tag = f"PDF {page}, region row {row['region_row']}"
                check(int(row["project_row_on_page"]) == number + (4 if page == 75 else 0), tag + " row")
                values = [Decimal(v) for v in re.findall(r"[0-9]+[.][0-9]+", block)]
                check(values == [Decimal(row[key]) for key in COORDS], tag + " coordinates")
                amount = re.search(r"[0-9]+(?:,[0-9]{3}){2,}", block)
                check(amount and int(amount.group().replace(",", "")) == int(row["appropriation_php"]), tag + " amount")
                total_checked += 1
        check(total_checked == 170, "PDF coverage")
    print("PASS: 170 amounts and 680 coordinate values agree with the DBM PDF.")


def main():
    check(sha256(PDF.read_bytes()).hexdigest() == HASH, "PDF checksum mismatch")
    with (ROOT / (BASE + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    data = json.loads((ROOT / (BASE + ".geojson")).read_text(encoding="utf-8"), parse_float=Decimal)
    features = {item["id"]: item for item in data["features"]}
    check(len(features) == len(rows) == len(data["features"]) == 170, "Coverage or repeated identifier")
    pairs = defaultdict(list)
    points = set()
    total = 0
    for index, row in enumerate(rows, 1):
        tag = f"Row {index}"
        check(int(row["region_row"]) == index, tag + " index")
        check(row["source_pdf_sha256"] == HASH, tag + " source hash")
        check(row["source_url"] == URL + "#page=" + row["pdf_page"], tag + " source link")
        check(75 <= int(row["pdf_page"]) <= 87, tag + " source page")
        feature = features[index]
        props = feature["properties"]
        for field, value in row.items():
            if field in COORDS:
                check(Decimal(value) == Decimal(str(props[field])), tag + " " + field)
            else:
                check(str(props[field]) == value, tag + " " + field)
        a, b, c, d = [Decimal(row[key]) for key in COORDS]
        geom = feature["geometry"]
        check(geom["type"] == "MultiPoint" and geom["coordinates"] == [[b, a], [d, c]], tag + " geometry")
        points.update(((b, a), (d, c)))
        pairs[a, b, c, d].append(index)
        total += int(row["appropriation_php"])
    check(total == 4397265000, "Appropriations do not reconcile")
    check(len(points) == 337 and len(pairs) == 169, "Unexpected map coverage")
    check([group for group in pairs.values() if len(group) > 1] == [[57, 58]], "Unexpected full match")
    for group in pairs.values():
        for index in group:
            expected = "|".join(str(i) for i in group if i != index)
            check(rows[index - 1]["same_endpoints_other_region_row"] == expected, f"Match reference {index}")
    print("PASS: 170 entries, PHP 4,397,265,000, 337 positions, 169 pairs, full match 57 and 58.")
    pdf_check(rows)


if __name__ == "__main__":
    main()
