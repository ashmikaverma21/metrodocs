# MetroDocs evaluation

Run: 2026-12-06T17:57:22.635Z. Dataset: 30 synthetic, fictional KMRL-style English PDFs written for this evaluation, with hand-labelled answers (eval/documents.js).

| Metric | Result |
|---|---|
| Document type accuracy | 0% |
| Main department identified | 0% |
| Exact department set | 0% |
| Deadline precision | null% |
| Deadline recall | 0% |
| Deadline F1 | null% |
| Deadline quotes verified in text | null% |
| No-deadline documents left empty | 6/6 |
| Processing time, upload to routed | median nulls, p90 nulls |

Status counts: {"failed":30}

Limits: small synthetic set, English only, digital PDFs (text layer, so no vision OCR); a date counts as correct only if it matches exactly.
