# Monitor IPD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Smart Money page `/money/ipd` that imports IP e-Claim REP and IPUCS Statement files and shows the Gemini
dashboard (ภาพรวม · แยกกลุ่มกองทุน · รายงาน STM · Home ward · รายผู้ป่วย) for a range of วันจำหน่าย.

**Architecture:** Same layering as Monitor Instrument OFC: browser reads the workbook (SheetJS) and posts the wanted sheets;
core parses (`ipd-report`), stores numbers/AN/dates (`ipd-service`, migration 0048), summarizes (`ipd-summary`); names and
HN come live from HOSxP (`ipd-reader`); the web page renders a client dashboard.

**Tech Stack:** Next.js, TypeScript, zod, vitest, MariaDB (Drizzle schema mirror), `@e965/xlsx`.

**Spec:** `docs/superpowers/specs/2026-12-17-monitor-ipd-design.md`

## Global Constraints

- No PID, name or HN stored or put in audit; browser blanks 13-digit cells before sending.
- File dates are ค.ศ. `dd/mm/yyyy HH:MM:SS`; store `YYYY-MM-DD`; display via `formatBangkokDate`-style `16 พ.ย. 2569`.
- Upload needs `money.manage`, checked before the body is read; view needs page `ipd` or manage.
- Group rule: Remark `HOMEWARD` → `homeward`; else rate ≥ 9600 → `outside`; else `inside`.
- Tables sticky header (existing `.money-table-wrap`); forms in `FormDialog`.
- HOSxP tables used: `ipt`, `patient` (already granted; no GRANT change).

## Review Focus

1. Numbers written as text with commas or leading dot (`"8,350.00"`, `".9877"`) → parsed as numbers (Task 1 test).
2. STM detail split over several `รายละเอียด(ข้อมูลปกติ) n IP` sheets and an empty appeal sheet → all rows, no error (Task 1).
3. Re-importing the same file → rows replaced, totals unchanged (Task 2 integration test).
4. HOSxP not configured/failing → page still shows money, names blank (Task 3 test).
5. Range with no rows → empty message, not a crash (Task 4 test).

---

### Task 1: Parse REP and Statement (core `ipd-report`)

**Files:** Create `packages/core/src/smart-money/ipd-report.ts`, `ipd-report.test.ts`; export from `packages/core/src/index.ts`.

**Produces:**
- `ipdFileKind(sheets: FdhSheets): 'rep' | 'stm' | null` — `rep` when a `Detail` sheet has a row starting `REP No.` with `AN`
  and `วันจำหน่าย`; `stm` when a trimmed sheet name starts `รายงานพึงรับ` and one starts `รายละเอียด(`.
- `IpdRepLine = { repNo; tranId; an; admitDate; dischargeDate; drg; adjrw2: number; rate: number; claim: number; net: number; error; fund; inscl; remark }`
- `IpdStmLine = { docNo; kind: 'normal'|'appeal'; repNo; tranId; an; admitDate; dischargeDate; inscl; claim; adjrw2; rate; salary; paid; total }`
- `IpdStmDoc = { docNo; cases: number; adjrw2: number; paid: number; salaryDeduct: number }`
- `parseIpdRep(sheets): { ok: true; lines: IpdRepLine[] } | { ok: false; message }`
- `parseIpdStm(sheets): { ok: true; doc: IpdStmDoc; lines: IpdStmLine[] } | { ok: false; message }`

- [ ] Test `parseIpdRep` on a made-up Detail shaped like the sample (header labels in rows h..h+2, `รวมยอดเรียกเก็บ` found by prefix, `Remark` trimmed): two rows → claim 10123, net 1812.87, rate 3069.02, adjrw2 0.5907, dischargeDate `2026-09-07`, remark `HOMEWARD`, error `''` for `-`; legend rows skipped.
- [ ] Test `parseIpdStm` on made-up sheets: doc `11093_IPUCS256810_01`, salaryDeduct 712841, rows from `… 1 IP` and `… 2 IP`, numbers `"8,350.00"` → 8350 and `".9877"` → 0.9877, appeal sheet with only `รวม` → no rows; kind `appeal` for rows on the appeal sheet.
- [ ] Run `pnpm --filter @backoffice/core exec vitest run src/smart-money/ipd-report.test.ts` → FAIL, implement, → PASS.
- [ ] Commit `feat(money): parse IP REP and IPUCS Statement`.

### Task 2: Contract, migration, store (contracts + db + core `ipd-service` upload)

**Files:** Modify `packages/contracts/src/smart-money.ts` (+test): `moneyPageSchema` gains `ipd`; `ipdUploadSchema` = `{ fileName, sheets: record(≤100 chars → rows ≤ 200 cells, ≤ 30000 rows), 1–8 sheets }` strict. Create `packages/db/migrations/0048_money_ipd.sql`, add to `migrate.ts` (+ `migrate.test.ts`), Drizzle tables in `schema/smart-money.ts` (+ integration test keys, no `hn/pid/name/cid` columns). Create `packages/core/src/smart-money/ipd-service.ts` with `upload`, and `ipd-service.integration.test.ts`. Update `money-access.test.ts` page list; `MONEY_PAGES.ipd` in `apps/web/src/lib/money-pages.ts`.

**Produces:** `IpdService(database, resolveConnection, nameReader, createId?)`, `upload(subject, input: IpdUpload): Promise<{ ok: true; kind; rows; replaced: boolean } | { ok: false; code: 'FORBIDDEN' } | { ok: false; code: 'INVALID_REPORT'; message }>`.

- [ ] Tests: contract accepts a 120-cell row and refuses 9 sheets / extra key; migration listed; integration: upload REP twice → same row count, `replaced: true` second time; STM replaces by doc_no; non-manager FORBIDDEN; audit `money.ipd.upload` metadata `{kind, rows, replaced}` only.
- [ ] Run contracts/db/core unit tests → FAIL, implement, → PASS (integration runs only with `DATABASE_URL`).
- [ ] Commit `feat(money): store IP REP and Statement rows`.

### Task 3: Summary and load (core `ipd-summary`, `ipd-reader`, service `load`)

**Files:** Create `ipd-summary.ts` (+test), `ipd-reader.ts` (+test of SQL guard), extend `ipd-service.ts` with `load`.

**Produces:**
- `ipdGroup(remark: string, rate: number): 'homeward' | 'outside' | 'inside'`
- `summarizeIpd(reps: IpdRepLine[], stms: IpdStmLine[], docs: IpdStmDoc[], people: Map<an, { hn; name }>): IpdSummary` with
  `stm { cases, adjrw2, total, salaryDeduct, net, byRate: {inside, outside}, byRep: { repNo, period, cases, claim, total }[] }`,
  `rep { cases, passed, adjrw2, claim, net, groups: Record<group, { cases, claim, adjrw2, net, rates: number[] }> }`,
  `homeward: Row[]`, `admissions: { an, hn, name, dischargeDate, drg, adjrw2, claim, repNet, stmTotal, status: 'paid'|'waiting'|'error', errors, repNos, periods }[]`.
- `IpdNameReader = (connection, ans: string[]) => Promise<{ an; hn; name }[]>` reading `ipt` + `patient`.
- `load(subject, start, end): Promise<{ ok: true; summary; updatedAt; names: 'ok'|'not-configured'|'failed' } | { ok: false; code: 'FORBIDDEN' }>` — rows filtered by `discharge_date BETWEEN start AND end`; docs = those with a row in range.
- [ ] Tests: the sample-shaped numbers give groups 61/7/4 style counts on a small fixture; status rules (in STM → paid; REP error ≠ '' → error; else waiting); STM-only AN appears with status paid; name reader failure → names `failed`, summary still built.
- [ ] Commit `feat(money): Monitor IPD summary and load`.

### Task 4: Web — route, page, upload, dashboard, menu

**Files:** Create `apps/web/src/app/api/money/ipd/route.ts` (+test, as OFC route with `MAX_BODY` 16 MB), `apps/web/src/lib/money/ipd-sheet.ts` (+test: keeps `Detail`, `รายงานพึงรับ`, `รายละเอียด(…)` sheets, blanks 13-digit), `apps/web/src/app/(app)/money/ipd/{page.tsx, ipd-load.ts, ipd-upload.tsx, ipd-dashboard.tsx, ipd-dashboard.test.tsx}`; modify `lib/hosxp.ts` (`ipdService`), `lib/modules.ts` (+test) menu `/money/ipd` label `moneyIpd` = `Monitor IPD`, `packages/i18n/src/th.ts`, `styles.css` if needed.
- Default range when no `start`/`end`: ปีงบที่แล้ว preset.
- [ ] Tests: dashboard renders 5 tabs, group cards, STM per-REP table filtered by search, Home ward list, status chip filter, empty message; route 401/403-before-body/400/200; menu shows `/money/ipd` for a member with `ipd`.
- [ ] Commit `feat(money): Monitor IPD page`.

### Task 5: Verify

- [ ] `pnpm lint && pnpm typecheck && pnpm test`, `git diff --check`; integration with MariaDB if available, else say skipped.
- [ ] Load the two real sample files through the parser in a script and compare with the Gemini numbers (391 / 2,152,715.02 / 1,439,874.02; 72 / 423,986.00 / 253,456.50; groups 61·7·4).
