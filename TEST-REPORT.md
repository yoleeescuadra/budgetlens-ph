# BudgetLens PH • private preview test report

Tested December 17, 2026.

## Data and reproducibility
- Supplied `dist/data/verify.py` passed with PyMuPDF: 170 amounts and 680 coordinates matched the original DBM PDF. Region VIII total: ₱4,397,265,000. 340 endpoints, 337 distinct positions, and 169 different ordered pairs. Only rows 57 and 58 match both endpoints; rows 20 and 21 do not.
- Three model test groups passed for counts, ordered precision, search, province/work filters, no results, reset, stable record identifiers, and invalid route fallback.
- The DBM Volume I-B index points to the PDF in the bundled citations. The live PDF could not be independently retrieved through web search, so an unchanged local PDF is also available through the UI.

## Browser checks (Chromium)
- Desktop: comparison shows both entries; keyboard Enter opens both records at the shared pin. The record detail displays the exact start and the source links to PDF page 79. Direct record links reopen the record and both budget and record links copy to the clipboard.
- Search: Tacloban with Unspecified province preserves both entries. A nonsensical search shows a clear empty state. Show all resets to 170 results. The work filter narrows the list. Methods and download links are visible.
- 360px viewport: verified no horizontal page overflow, both selected pins unobstructed and both comparison cards rendered. Opened Find a town, searched Hilongos, and opened the record.
- Simulated missing street tile URL: browser displayed the failure message and the fallback map kept both pins clickable; a shared pin still listed both records. The simulation assets are not included in the preview or source archive.
- No physical phone or Safari test. Map tiles depend on OpenStreetMap availability; the local coastline and entries do not.
