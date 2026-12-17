import type { NhsoCell } from '@backoffice/contracts';
import { fdhIsoDate, fdhNum, fdhStr, type FdhSheets } from './fdh-report';

/** One admission of an IP e-Claim REP (sheet Detail). No name, HN or PID is kept; matching with the Statement is by AN. */
export type IpdRepLine = {
  repNo: string; tranId: string; an: string; admitDate: string; dischargeDate: string; drg: string;
  adjrw2: number; rate: number; claim: number; net: number; error: string; fund: string; inscl: string; remark: string;
};
/** One admission of an IPUCS Statement (sheets รายละเอียด(ข้อมูลปกติ) n IP and รายละเอียด(ข้อมูลอุทธรณ์) IP). */
export type IpdStmLine = {
  docNo: string; kind: 'normal' | 'appeal'; repNo: string; tranId: string; an: string; admitDate: string; dischargeDate: string; inscl: string;
  claim: number; adjrw2: number; rate: number; salary: number; paid: number; total: number;
};
/** The Statement's own totals (sheet รายงานพึงรับ, ข้อมูลปกติ + ข้อมูลอุทธรณ์); หักเงินเดือน exists only here. */
export type IpdStmDoc = { docNo: string; cases: number; adjrw2: number; paid: number; salaryDeduct: number };

export type IpdRepParsed = { ok: true; lines: IpdRepLine[] } | { ok: false; message: string };
export type IpdStmParsed = { ok: true; doc: IpdStmDoc; lines: IpdStmLine[] } | { ok: false; message: string };

type Row = readonly NhsoCell[] | null | undefined;
type Table = readonly Row[];
const NOT_REP = 'ไม่ใช่ไฟล์ REP ผู้ป่วยใน (ต้องมีชีต Detail ที่มี REP No., AN และวันจำหน่าย)';
const NOT_STM = 'ไม่ใช่ไฟล์ Statement ผู้ป่วยใน (ต้องมีชีตรายงานพึงรับ รายละเอียด และเลขที่เอกสาร)';

const cell = (row: Row, at: number) => (at < 0 ? '' : fdhStr(row?.[at] ?? ''));
const num = (row: Row, at: number) => (at < 0 ? 0 : fdhNum(row?.[at] ?? null));
const norm = (value: string) => value.replace(/\s+/g, ' ').trim();
/** `-` is how the files write "nothing". */
const clean = (value: string) => (value === '-' ? '' : value);
/** The files write dates ค.ศ. (`02/09/2026 15:35:00`); a year over 2400 is taken as พ.ศ. */
const day = (value: string) => fdhIsoDate(value.replace(/\s*\/\s*/g, '/').trim(), false);
const isNumber = (value: string) => /^\d+$/.test(value);

const sheetsWhere = (sheets: FdhSheets, test: (name: string) => boolean) => Object.keys(sheets).filter((key) => test(key.trim())).sort((a, b) => a.trim().localeCompare(b.trim(), 'th', { numeric: true }));
const sheetWhere = (sheets: FdhSheets, test: (name: string) => boolean): Table | null => { const name = sheetsWhere(sheets, test)[0]; return name ? (sheets[name] ?? []) : null; };
const findRow = (table: Table, test: (row: Row) => boolean, from = 0) => { for (let i = from; i < table.length; i++) if (test(table[i])) return i; return -1; };
/** The first column whose label, across the header rows, matches; labels are compared with their spaces and line breaks squeezed. */
const columnOf = (rows: readonly Row[], match: (label: string) => boolean) => {
  for (const row of rows) for (let i = 0; i < (row?.length ?? 0); i++) if (match(norm(cell(row, i)))) return i;
  return -1;
};
const is = (label: string) => (value: string) => value === label;
const starts = (label: string) => (value: string) => value.startsWith(label);

const IS_DETAIL = (name: string) => name === 'Detail';
const IS_STM_SUMMARY = (name: string) => name.startsWith('รายงานพึงรับ');
const IS_STM_DETAIL = (name: string) => name.startsWith('รายละเอียด(');
const repHead = (table: Table) => findRow(table, (row) => norm(cell(row, 0)) === 'REP No.' && columnOf([row], is('AN')) >= 0 && columnOf([row], is('วันจำหน่าย')) >= 0);

/** REP when Detail has the IP header (REP No., AN, วันจำหน่าย); Statement when it has รายงานพึงรับ and a รายละเอียด sheet. */
export function ipdFileKind(sheets: FdhSheets): 'rep' | 'stm' | null {
  const detail = sheetWhere(sheets, IS_DETAIL);
  if (detail && repHead(detail) >= 0) return 'rep';
  if (sheetWhere(sheets, IS_STM_SUMMARY) && sheetWhere(sheets, IS_STM_DETAIL)) return 'stm';
  return null;
}

/** Every admission row of Detail (column 0 a REP number); the legend under the table is skipped. */
export function parseIpdRep(sheets: FdhSheets): IpdRepParsed {
  const detail = sheetWhere(sheets, IS_DETAIL);
  if (!detail) return { ok: false, message: NOT_REP };
  const head = repHead(detail);
  if (head < 0) return { ok: false, message: NOT_REP };
  const labels = detail.slice(head, head + 3);
  const col = {
    tran: columnOf(labels, is('TRAN_ID')), an: columnOf(labels, is('AN')), admit: columnOf(labels, is('วันเข้ารักษา')), discharge: columnOf(labels, is('วันจำหน่าย')),
    net: columnOf(labels, is('ชดเชยสุทธิ')), error: columnOf(labels, is('Error Code')), fund: columnOf(labels, is('กองทุนย่อย')), inscl: columnOf(labels, is('สิทธิหลัก')),
    drg: columnOf(labels, is('DRG')), claim: columnOf(labels, starts('รวมยอดเรียกเก็บ')), rate: columnOf(labels, starts('อัตราจ่าย')), adjrw2: columnOf(labels, starts('AdjRW2')), remark: columnOf(labels, is('Remark'))
  };
  if (col.tran < 0 || col.claim < 0 || col.net < 0) return { ok: false, message: NOT_REP };
  const lines: IpdRepLine[] = [];
  for (const row of detail.slice(head + 1)) {
    const repNo = cell(row, 0);
    const tranId = cell(row, col.tran);
    if (!isNumber(repNo) || !isNumber(tranId)) continue;
    lines.push({
      repNo, tranId, an: clean(cell(row, col.an)), admitDate: day(cell(row, col.admit)), dischargeDate: day(cell(row, col.discharge)), drg: clean(cell(row, col.drg)),
      adjrw2: num(row, col.adjrw2), rate: num(row, col.rate), claim: num(row, col.claim), net: num(row, col.net), error: clean(cell(row, col.error)),
      fund: clean(cell(row, col.fund)), inscl: clean(cell(row, col.inscl)), remark: clean(cell(row, col.remark))
    });
  }
  return { ok: true, lines };
}

/** The ผู้ป่วยใน row of each block (ข้อมูลปกติ, ข้อมูลอุทธรณ์) of รายงานพึงรับ, added together. */
function stmDoc(table: Table, docNo: string): IpdStmDoc {
  const doc: IpdStmDoc = { docNo, cases: 0, adjrw2: 0, paid: 0, salaryDeduct: 0 };
  let col: { cases: number; adjrw2: number; paid: number; salary: number; salary380: number } | null = null;
  for (const row of table) {
    if (norm(cell(row, 0)) === 'ประเภท') {
      const labels = [row];
      col = { cases: columnOf(labels, starts('จำนวนราย')), adjrw2: columnOf(labels, starts('ผลรวม ADJRW')), paid: columnOf(labels, is('จ่ายชดเชย')), salary: columnOf(labels, is('ยอดหักเงินเดือน สป.')), salary380: columnOf(labels, starts('ยอดหักเงินเดือน adjrw')) };
      continue;
    }
    if (!col || norm(cell(row, 0)) !== 'ผู้ป่วยใน') continue;
    doc.cases += num(row, col.cases);
    doc.adjrw2 += num(row, col.adjrw2);
    doc.paid += num(row, col.paid);
    doc.salaryDeduct += num(row, col.salary) + num(row, col.salary380);
  }
  const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;
  return { docNo, cases: doc.cases, adjrw2: round(doc.adjrw2, 4), paid: round(doc.paid, 2), salaryDeduct: round(doc.salaryDeduct, 2) };
}

/** The document totals plus every admission row of every รายละเอียด sheet; rows of the อุทธรณ์ sheet are `appeal`. */
export function parseIpdStm(sheets: FdhSheets): IpdStmParsed {
  const summary = sheetWhere(sheets, IS_STM_SUMMARY);
  const details = sheetsWhere(sheets, IS_STM_DETAIL);
  if (!summary || details.length === 0) return { ok: false, message: NOT_STM };
  const docAt = findRow(summary, (row) => /^เลขที่เอกสาร\s+\S+/.test(cell(row, 0)));
  if (docAt < 0) return { ok: false, message: NOT_STM };
  const docNo = cell(summary[docAt], 0).replace(/^เลขที่เอกสาร\s+/, '').trim();
  const lines: IpdStmLine[] = [];
  for (const name of details) {
    const table = sheets[name] ?? [];
    const kind = name.includes('อุทธรณ์') ? 'appeal' : 'normal';
    const head = findRow(table, (row) => norm(cell(row, 0)) === 'REP' && columnOf([row], is('AN')) >= 0);
    if (head < 0) continue;
    const labels = table.slice(head, head + 3);
    const col = {
      tran: columnOf(labels, is('TRAN_ID')), an: columnOf(labels, is('AN')), admit: columnOf(labels, is('วันเข้ารักษา')), discharge: columnOf(labels, is('วันจำหน่าย')),
      inscl: columnOf(labels, is('MAININSCL')), claim: columnOf(labels, is('เรียกเก็บ')), adjrw2: columnOf(labels, is('AdjRW2')), rate: columnOf(labels, is('อัตราจ่าย')),
      salary: columnOf(labels, is('เงินเดือน')), paid: columnOf(labels, is('ยอดชดเชยที่จ่ายจริง')), total: columnOf(labels, is('ยอดชดเชยทั้งสิ้น'))
    };
    for (const row of table.slice(head + 1)) {
      const repNo = cell(row, 0);
      const an = clean(cell(row, col.an));
      if (!isNumber(repNo) || !an) continue;
      lines.push({
        docNo, kind, repNo, tranId: clean(cell(row, col.tran)), an, admitDate: day(cell(row, col.admit)), dischargeDate: day(cell(row, col.discharge)), inscl: clean(cell(row, col.inscl)),
        claim: num(row, col.claim), adjrw2: num(row, col.adjrw2), rate: num(row, col.rate), salary: num(row, col.salary), paid: num(row, col.paid), total: num(row, col.total)
      });
    }
  }
  return { ok: true, doc: stmDoc(summary, docNo), lines };
}
