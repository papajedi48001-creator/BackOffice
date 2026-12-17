# Monitor IPD — design

Requested by wasan, 2026-12-17, from a Gemini Canvas page ("แดชบอร์ดสรุปรายงาน STM และ e-Claim (REP 690900337)") built
from two files: `STM_11093_IPUCS256810_01.xls` and `eclaim_11093_IP_25690930_164533543.xls`. The user added: "สามารถนำเข้า
rep/statement และ มีช่องวันที่เหมือน monitor ตัวอื่นๆ" and chose **วันจำหน่าย** for the date range. Approved 2026-12-17 ("ok").

## Intent

ติดตามการเบิกชดเชยผู้ป่วยใน UC: what was sent (e-Claim REP), what NHSO paid (Statement IPUCS), split by กลุ่มกองทุน
(อัตราจ่าย) and Home ward, for any range of วันจำหน่าย, with the files imported in BackOffice instead of a one-off Gemini page.

## Files (samples received 2026-12-17)

### REP `eclaim_<hcode>_IP_<date>_<n>.xls` — sheet `Detail`
- `เลขที่เอกสาร eclaim_…` on row 1; header row starts with `REP No.`, labels spread over that row and the two below it.
- One row per admission: REP No., TRAN_ID, HN, AN, PID, ชื่อ-สกุล, วันเข้ารักษา, วันจำหน่าย (`dd/mm/yyyy HH:MM:SS`, **ค.ศ.**),
  ชดเชยสุทธิ (สปสช.), Error Code, กองทุนย่อย, สิทธิหลัก, DRG, RW, `รวมยอดเรียกเก็บ (1.3)`, `อัตราจ่าย/Point (4)`,
  `AdjRW2 (8 = 6x7)`, `Remark` (e.g. `HOMEWARD`), SEQ NO. Rows end where column 0 is no longer a number (legend below).
- Sample: 72 ราย, AdjRW2 54.7931, เรียกเก็บ 423,986.00, ชดเชยสุทธิ 253,456.50 (matches the Gemini page).

### Statement `STM_<hcode>_IPUCS<yyyymm>_<nn>.xls`
- Sheet ` รายงานพึงรับ ` (names carry spaces; match trimmed): `เลขที่เอกสาร 11093_IPUCS256810_01`; under "ข้อมูลปกติ" a row
  `ผู้ป่วยใน` with จำนวน REP, จำนวนราย, ผลรวม ADJRW, จ่ายชดเชย, ยอดหักเงินเดือน สป., ยอดหักเงินเดือน adjrw paid*380; the
  same block under "ข้อมูลอุทธรณ์"; `รวม` gives the net after salary.
- Sheets ` รายละเอียด(ข้อมูลปกติ) 1 IP` (there may be `2 IP`, … for big files) and ` รายละเอียด(ข้อมูลอุทธรณ์) IP`: header
  row starts with `REP`; one row per admission: REP, TRAN_ID, HN, AN, PID, ชื่อ, วันเข้ารักษา, วันจำหน่าย (ค.ศ.), MAININSCL,
  เรียกเก็บ, then (second header row) พรบ., AdjRW, CCUF, AdjRW2, อัตราจ่าย, เงินเดือน, IP ยอดชดเชยที่จ่ายจริง … and
  `ยอดชดเชยทั้งสิ้น`. Numbers may be text with commas (`"8,350.00"`, `".9877"`).
- Sample: 11 REP, 391 ราย, AdjRW2 253.2353, จ่ายชดเชย 2,152,715.02, หักเงินเดือน สป. 712,841, สุทธิ 1,439,874.02.

STM TRAN_IDs (FDH) differ from REP TRAN_IDs (e-Claim), so REP and STM are matched by **AN**.

## Storage (migration 0048) — numbers, codes, AN and dates only

No PID, name or HN is stored (as Monitor Instrument OFC); the browser blanks 13-digit IDs before sending.
- `money_ipd_rep` PK (rep_no, tran_id): an, admit_date, discharge_date, drg, adjrw2, rate, claim, net, error_code, fund
  (กองทุนย่อย), inscl (สิทธิหลัก), remark, uploaded_at/by.
- `money_ipd_stm` PK (doc_no, kind, rep_no, an) where kind is `normal` | `appeal`: tran_id, admit_date, discharge_date, inscl,
  claim, adjrw2, rate, salary, paid (IP ยอดชดเชยที่จ่ายจริง), total (ยอดชดเชยทั้งสิ้น), uploaded_at/by.
- `money_ipd_stm_doc` PK doc_no: cases, adjrw2, paid, salary_deduct (สป. + adjrw paid*380, ปกติ + อุทธรณ์), uploaded_at/by.
- Importing a file again **replaces**: a REP file deletes the rows of its REP numbers first, a Statement deletes its doc_no
  first; all in one transaction with the audit event `money.ipd.upload` {kind, rows, replaced} (no numbers, names or doc no).

## Page `/money/ipd` "Monitor IPD"

- New `MoneyPage` value `ipd`; menu item under Smart Money; members given the page or Smart Money managers see it; upload
  needs `money.manage`, checked on the server before the body is read.
- Search card: the TTM filter (ตั้งแต่/ถึงวันที่ + ปุ่มลัด) on **วันจำหน่าย**; with no range in the URL the page opens on
  **ปีงบที่แล้ว** because Statements arrive months late. ผู้ดูแลเห็นปุ่ม **นำเข้า REP / Statement** (FormDialog, many files,
  the server tells REP from STM by its sheets; result line per file).
- Banner: "Monitor IPD — ผู้ป่วยใน UC: e-Claim REP เทียบ Statement" with the range text and the last import time.
- Tabs (client state, `nhso-tabs`):
  1. **ภาพรวม** — รวม ราย / ชดเชยรวม (STM + REP), card STM (ราย, ผลรวม AdjRW2, ยอดชดเชยทั้งสิ้น, หักเงินเดือน สป. and
     สุทธิ of the Statements that have rows in the range), card e-Claim (ราย, AdjRW2, เรียกเก็บ, ชดเชยสุทธิ, ผ่าน %).
  2. **แยกกลุ่มกองทุน (REP)** — three cards and a table: Home ward (`Remark = HOMEWARD`), UC IP ต่างจังหวัดและสิทธิว่าง
     (อัตราจ่าย ≥ 9,600), UC IP วาริชภูมิและต่างอำเภอในจังหวัด (the rest); each ราย (%), เรียกเก็บ, AdjRW2, ชดเชยสุทธิ and its
     อัตราจ่าย values; a bar chart of ชดเชยสุทธิ per group; total row.
  3. **รายงาน STM** — cards by อัตราจ่าย group (same ≥ 9,600 rule: ในจังหวัด / ต่างจังหวัด); bar chart เรียกเก็บ vs
     ยอดชดเชยทั้งสิ้น per REP; table per REP (ลำดับ, เลขที่ REP, งวด STM, จำนวนราย, เรียกเก็บ, ยอดชดเชยทั้งสิ้น) with a search box
     and a total row.
  4. **Home ward** — the HOMEWARD admissions: HN, AN, ชื่อ-สกุล, วันรับ, วันจำหน่าย, เรียกเก็บ, AdjRW2, ชดเชยสุทธิ, search.
  5. **รายผู้ป่วย** — every AN in REP or STM in the range with สถานะ: ได้รับแล้ว (in a Statement) · รอ Statement (REP passed,
     no Statement) · ติด Error (REP Error Code, not in a Statement); status chips with counts, search, columns วันจำหน่าย,
     ชื่อ (HN), AN, DRG, AdjRW2, เรียกเก็บ, ชดเชย REP, ได้รับ STM, สถานะ, Error, REP No., งวด STM.
- ชื่อ-สกุล and HN come live from HOSxP (`ipt` an → hn, `patient`), already granted; if HOSxP is not set up or fails the
  tables show AN only with a one-line note, the money figures still show.
- Dates read `16 พ.ย. 2569`; tables use the sticky header; numbers `.money-number`.

## Approaches

1. **Stored REP/STM rows + live HOSxP names (chosen):** same as Monitor Instrument OFC; no patient data copied; date range is
   a plain SQL filter.
2. Store the whole files encrypted as FDH does: keeps names without HOSxP but needs the national-ID key and loads every
   document to filter by date. Heavier for no gain here.
3. Compute in the browser from files each time (the Gemini way): nothing kept, no history, no date range across files.

## Calls made by the builder

- Group rule: Remark `HOMEWARD` first, then อัตราจ่าย ≥ 9,600 = ต่างจังหวัด/สิทธิว่าง, else ในจังหวัด. Reproduces the Gemini
  numbers (61 / 7 / 4 ราย; 168,304.84 / 56,917.26 / 28,234.40 บาท).
- หักเงินเดือน is only per Statement. When the range holds only part of a Statement (fewer rows than its จำนวนราย), the
  deduction counted is its share by ยอดชดเชย, and the card says so; the sample STM 256810 has discharges from Sep–Oct 2025,
  so ปีงบที่แล้ว (FY2569) holds 254 of its 391 rows.
- งวด STM shows the doc number without the hcode (`IPUCS256810_01`).
- The Gemini "พิมพ์รายงาน" button is left out (the browser print works).

## Non-goals

Comparing with all HOSxP admissions (ยังไม่ส่ง), other funds (OFC/LGO/SSS IP), editing or deleting files from the page.
