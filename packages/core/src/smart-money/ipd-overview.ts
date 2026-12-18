import type { IpdAdmission, IpdGroup } from './ipd-summary';

/** สิทธิ UC in HOSxP (`pttype.hipdata_code`), as in ttm-rules: UCS, WEL, DIS. */
export const IPD_UC_HIPDATA = ['UCS', 'WEL', 'DIS'] as const;
/** `patient.chwpart` of จังหวัดสกลนคร, where โรงพยาบาลวาริชภูมิ is: an AN not yet sent from here is ในจังหวัด. */
export const IPD_HOME_PROVINCE = '47';

/** A UC admission read from HOSxP (`ipt` → `pttype`, `patient`). */
export type IpdHosxpAdmission = { an: string; hn: string; name: string; dischargeDate: string; province: string };
/** ได้รับโอนแล้ว (Statement), ติด C (REP Error Code), ส่ง REP แล้วรอ Statement, ยังไม่ส่ง REP (HOSxP only). */
export type IpdOverviewStatus = 'paid' | 'error' | 'waiting' | 'unsent';
export type IpdOverviewRow = {
  an: string; hn: string; name: string; group: IpdGroup; dischargeDate: string; adjrw2: number; claim: number; stmTotal: number | null;
  inHosxp: boolean; inRep: boolean; inStm: boolean; status: IpdOverviewStatus; errors: string[];
};
/** `base` is AN (HOSxP), or every AN when HOSxP could not be read; CMI is `adjrw2 / base` as on the Gemini page. */
export type IpdOverviewTotals = { base: number; hosxp: number; rep: number; stm: number; error: number; waiting: number; unsent: number; adjrw2: number; claim: number; paid: number };
export type IpdOverview = {
  hosxp: 'ok' | 'not-configured' | 'failed';
  rows: IpdOverviewRow[];
  groups: Record<IpdGroup, IpdOverviewTotals>;
  total: IpdOverviewTotals;
  /** AN (HOSxP) by month of วันจำหน่าย (every AN when HOSxP could not be read) and รายรับ STM. */
  months: { month: string; groups: Record<IpdGroup, { hosxp: number; paid: number }> }[];
};

const GROUPS: readonly IpdGroup[] = ['inside', 'outside', 'homeward'];
const r2 = (value: number) => Math.round(value * 100) / 100;
const r4 = (value: number) => Math.round(value * 10_000) / 10_000;

function totals(rows: readonly IpdOverviewRow[], useHosxp: boolean): IpdOverviewTotals {
  const count = (test: (row: IpdOverviewRow) => boolean) => rows.filter(test).length;
  const hosxp = count((row) => row.inHosxp);
  return {
    base: useHosxp ? hosxp : rows.length, hosxp, rep: count((row) => row.inRep), stm: count((row) => row.inStm),
    error: count((row) => row.status === 'error'), waiting: count((row) => row.status === 'waiting'), unsent: count((row) => row.status === 'unsent'),
    adjrw2: r4(rows.reduce((sum, row) => sum + row.adjrw2, 0)), claim: r2(rows.reduce((sum, row) => sum + row.claim, 0)), paid: r2(rows.reduce((sum, row) => sum + (row.stmTotal ?? 0), 0))
  };
}

/**
 * ภาพรวม Monitor IPD: every UC AN discharged in the range in HOSxP, matched by AN with the REP/Statement admissions of the same
 * range. An AN only in HOSxP is ยังไม่ส่ง REP and is grouped by จังหวัดตามที่อยู่; the rest keep their REP/Statement group and status.
 */
export function ipdOverview(admissions: readonly IpdAdmission[], hosxp: readonly IpdHosxpAdmission[], state: IpdOverview['hosxp']): IpdOverview {
  const fromHosxp = new Map(hosxp.filter((row) => row.an).map((row) => [row.an, row]));
  const claimed = new Set(admissions.map((row) => row.an));
  const rows: IpdOverviewRow[] = [
    ...admissions.map((row): IpdOverviewRow => {
      const h = fromHosxp.get(row.an);
      return {
        an: row.an, hn: h?.hn || row.hn, name: h?.name || row.name, group: row.group ?? 'inside', dischargeDate: row.dischargeDate || h?.dischargeDate || '',
        adjrw2: row.adjrw2, claim: row.claim, stmTotal: row.stmTotal, inHosxp: Boolean(h), inRep: row.repNos.length > 0, inStm: row.stmTotal !== null,
        status: row.status, errors: row.errors
      };
    }),
    ...[...fromHosxp.values()].filter((row) => !claimed.has(row.an)).map((row): IpdOverviewRow => ({
      an: row.an, hn: row.hn, name: row.name, group: row.province.trim() === IPD_HOME_PROVINCE ? 'inside' : 'outside', dischargeDate: row.dischargeDate,
      adjrw2: 0, claim: 0, stmTotal: null, inHosxp: true, inRep: false, inStm: false, status: 'unsent', errors: []
    }))
  ].sort((a, b) => b.dischargeDate.localeCompare(a.dischargeDate) || a.an.localeCompare(b.an));

  const useHosxp = state === 'ok';
  const byMonth = new Map<string, Record<IpdGroup, { hosxp: number; paid: number }>>();
  for (const row of rows) {
    const month = row.dischargeDate.slice(0, 7);
    if (!month) continue;
    const slot = byMonth.get(month) ?? { inside: { hosxp: 0, paid: 0 }, outside: { hosxp: 0, paid: 0 }, homeward: { hosxp: 0, paid: 0 } };
    if (row.inHosxp || !useHosxp) slot[row.group].hosxp += 1;
    slot[row.group].paid = r2(slot[row.group].paid + (row.stmTotal ?? 0));
    byMonth.set(month, slot);
  }
  return {
    hosxp: state,
    rows,
    groups: Object.fromEntries(GROUPS.map((group) => [group, totals(rows.filter((row) => row.group === group), useHosxp)])) as Record<IpdGroup, IpdOverviewTotals>,
    total: totals(rows, useHosxp),
    months: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, groups]) => ({ month, groups }))
  };
}
