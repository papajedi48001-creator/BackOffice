# monitor กายภาพบำบัด — design

Requested by wasan, 2026-12-17 (thread "เพิ่ม monitor กายภาพบำบัด").

## Intent

หน้า Smart Money ใหม่สำหรับงานกายภาพบำบัด: "copy monitor แพทย์แผนไทย แล้วเปลี่ยนรหัสแผนกเป็น 015" และมี dashboard
ตามภาพตัวอย่าง (Gemini) อยู่บนสุดใต้ช่องวันที่ ผู้ใช้เลือกแบบ A2 "สดใสมีชีวิต" จากตัวอย่างที่คลิกได้
(`/mnt/project-files/physio-monitor/dashboard-a-animated.html`, artifact "แบบ A มี animation 3 แบบ").

## Source (HOSxP, read only, live like TTM)

- Visit กายภาพบำบัด = `ovst.main_dep = '015'` (แผนก 015) with `ovst.vstdate` in the range. Reading of the user's "รหัสแผนก 015";
  told to the user, who may correct it. The code is one constant `PHYSIO_DEPCODE`.
- Per visit: vn, hn, vstdate, vsttime, an, pttype (+ name, hipdata_code), doctor (`ovst.doctor` → `doctor.name`), patient name,
  main diagnosis (`ovstdiag.diagtype = '1'`, first by code) with the name of its 3-character ICD-10 group from `icd101`.
- Charges: `opitemrece` of those vns summed by vn + icode (drug or not, item name, income) — as TTM.
- รายเก่า: HN that has an earlier 015 visit before the range start; the rest are รายใหม่.
- ช่วงก่อนหน้า: number of 015 visits in the same-length range just before (for "▲/▼ x% เทียบช่วงก่อน").
- ขาดนัด (best effort): `oapp` rows with `depcode = '015'` and `nextdate` in the range up to yesterday (today's may still come); missed = no `ovst`
  of that HN on that date. Run separately; if HOSxP refuses (column/table/grant) the card shows "รอข้อมูล" and the page still loads.
- New HOSxP table: `oapp` (SELECT). Added to `infra/hosxp/grant-backoffice-api.sql`; the user gets the GRANT before merge.

## Dashboard (A2, top of page, under the date card)

Same structure as the example image: 4 KPI cards, then 3 + 3 cards.

| Card | Value |
|---|---|
| ปริมาณผู้รับบริการรวม (Visits) | visits; % vs previous range; OPD % / IPD % (visits with AN); เคสใหม่ / เคสเก่า (people) |
| เวลารอคอยเฉลี่ย | รอข้อมูล (no source in HOSxP) |
| อัตราผู้ป่วยขาดนัด | missed / appointments from `oapp`; รอข้อมูล if unreadable or no appointments |
| ความพึงพอใจเฉลี่ย | รอข้อมูล |
| กลุ่มโรค 5 อันดับแรก | pie of the top 5 ICD-10 groups (3 chars) by people, % of the five |
| ผลสัมฤทธิ์การรักษา | รอข้อมูล |
| ภาระงานนักกายภาพบำบัด | per `ovst.doctor`: visits per working day (days with any visit), split Manual Therapy / Modality; average per person per day; overall Manual/Modality share of procedure lines |
| การใช้ทรัพยากรเครื่องมือ | 3 gauges Ultrasound, Shockwave, Traction: % of visits with a matching item name; ≥ 75 High, ≥ 50 Mid, else Normal |
| สัดส่วนสิทธิการรักษา / รายได้ | donut of people by กลุ่มสิทธิ (TTM groups), top 4 + อื่น ๆ; amount in the tooltip |
| Patient Education | รอข้อมูล |

- Modality = non-drug line whose name has (Latin words matched at the start of a word, so `tens` is not found in "Extension") ultrasound/อัลตร้า, shock/ช็อก/ช็อค, traction/ดึง, hot pack/แผ่นร้อน/ประคบร้อน, cold/ประคบเย็น, TENS/กระตุ้นไฟฟ้า/electrical, laser/เลเซอร์, SWD/คลื่นสั้น, infrared, paraffin/พาราฟิน. Manual Therapy = other non-drug lines except ค่าบริการผู้ป่วยนอก.
- Animation (A2, recorded as a DESIGN.md Motion exception): cards rise in one by one; numbers count up; pie/donut sweep; bars grow; gauge needles swing; coloured top border per card, icon badge in the card colour, icons bob slowly, background glows drift, cards lift on hover. All off under `prefers-reduced-motion`. Replays on every range change.
- Hover shows the value (`title` / tooltip); clicking a legend row dims the others.
- Colours come from tokens (`--chart-*`, `--accent`), no new hex in page styles.

## Copied from monitor แพทย์แผนไทย (below the dashboard)

- Date card (`TtmFilter`, presets; with no range in the address the page opens on เดือนนี้, unlike TTM's วันนี้), banner "สรุปผลการดำเนินงาน · งานกายภาพบำบัด · โรงพยาบาลวาริชภูมิ".
- ตารางสรุปตามสิทธิ: คน · ค่าหัตถการ/บริการ (non-drug) · ค่ายา/เวชภัณฑ์ (drug) · รวม, head rows ทั้งหมด / IPD / นอกเวลา (หลัง 16:00), with the KPI column beside it.
- สรุปตามช่วงเวลา รายวัน/รายเดือน/รายปีงบ (table).
- ผู้ให้บริการ and รายการค่าบริการ (top items) tables.
- รายชื่อผู้รับบริการ with search (date, time, HN, name, สิทธิ, การวินิจฉัย, ผู้ให้บริการ, amounts).
- Not copied: ตรวจสอบการจับคู่รหัส page, Excel export (can follow).

## Access

New `MoneyPage` value `physio` (`/money/physio`, menu "monitor กายภาพบำบัด" after แพทย์แผนไทย): members given the page or Smart Money managers, like TTM. No migration (page is a varchar).

## Approaches

1. **New physio reader + summary, TTM UI pieces reused (chosen).** PT has no `health_med_service`, and TTM's massage/herb categories do not fit, so the data layer is new while the filter, table styles and layout are shared.
2. Parameterise the TTM reader with a department code. Rejected: TTM is driven by `health_med_service`, not a department; it would bend TTM's rules for a different service.
3. Store nightly copies. Rejected as for every other monitor: live read keeps no patient copy.

## Left to the builder

Exact keyword lists, table column widths, tooltip wording.

## Round 2 (2026-12-18)

- ผู้ให้บริการ / รายการค่าบริการ cards: 25% / 75% (`.physio-split`, stacks under 1100px).
- ความพึงพอใจเฉลี่ย comes from the PT Google Form responses sheet `1SfligOea-kwlqCzh2zqsQdqsHZyEVVRhVezlKnqs-3o` (gid `289716400`), read server-side as CSV through the public `gviz/tq?tqx=out:csv` endpoint (the sheet is shared "anyone with the link"). No credentials; Next's data cache keeps the CSV for 5 minutes, and only dates and scores are parsed.
  - Score columns: every header with `[...]` (the rating grid, 10 items); a cell counts when it starts with 1–5 (`5 = 😍มากที่สุด`).
  - Responses are kept when ประทับเวลา (`d/M/yyyy, H:mm:ss`, Bangkok; a Buddhist year is converted) falls in the chosen range.
  - Card: average of all scores in range to 2 decimals `/ 5`, `คิดเป็น X%` (average ÷ 5), `จาก N แบบประเมิน`. No responses → รอข้อมูล "ยังไม่มีแบบประเมินในช่วงนี้". Sheet unreachable (5 s timeout, cached 5 min) → รอข้อมูล "อ่าน Google Sheet ไม่ได้"; the rest of the page still loads. Free-text answers are never read out.
  - Approaches: (1) server fetch of the public CSV (chosen: no key, works as soon as the sheet is shared); (2) Sheets API with a service account (needs a Google Cloud key on .251); (3) manual CSV upload (stale, extra work).
