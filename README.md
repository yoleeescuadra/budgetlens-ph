# BudgetLens PH

Static, buildless FY 2026 snapshot of Eastern Visayas farm-to-market road appropriations. Serve `docs/` over HTTP. No account, token, or API key is needed for the core app.

```sh
python3 -m http.server 8000 --directory docs
# Open http://localhost:8000 in your browser.
node --test tests/model.test.mjs
```

## Independently verify the evidence

In `docs/data`, which contains the supplied `verify.py`, original DBM PDF, CSV and GeoJSON, run `python3 verify.py`. PyMuPDF is optional, but adds direct checking against the PDF text. The packaged verifier passed with PyMuPDF: 170 amounts and 680 coordinate values agreed. The snapshot has 170 entries totaling ₱4,397,265,000, 340 endpoint instances at 337 positions and 169 ordered pairs. Only rows 57 and 58 match both endpoints. Rows 20 and 21 share only one endpoint. The Tacloban rows (97 and 152) retain their unspecified province.

The example is on [DBM PDF page 79](https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2026/VolumeIB/FMR.pdf#page=79), printed page 818, project rows 3 and 4. Search the actual document for Kadaohan and Kang-iras. Both entries list the same endpoints, but their locations, construction and expenditure are not established by the budget. Endpoint markers are not a road alignment. The CSV and GeoJSON describe the same rows, not two sets of spending.

## Project files

- `docs/index.html`, `style.css`, `app.js`: responsive application and navigation.
- `docs/model.js`: deterministic search, filters, counts and link parsing.
- `docs/map.js` and `docs/map-vendor/`: Leaflet, Natural Earth offline footprint and optional OSM street context; see provenance and licenses in map-vendor.
- `docs/data/`: unchanged CSV, GeoJSON, DBM PDF and verifier.
- `tests/` and `TEST-REPORT.md`: repeatable model checks and observed browser checks.

The public edition works without an account. The personal preview is separate.

## Source and scope

This independent, noncommercial release uses the official Philippine FY 2026 General Appropriations Act (DBM Volume I-B, Farm-to-Market Roads). The CSV and GeoJSON are factual extracts, not two amounts to add together. The official budget, not this app, is authoritative. See Section 175 of [RA 8293](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/4371) on official legislative texts and mere data. Map dependencies carry their own attribution and licenses in `docs/map-vendor/`.
