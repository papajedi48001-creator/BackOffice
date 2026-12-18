import type { IpdRepLine, IpdStmDoc, IpdStmLine } from './ipd-report';

/** กลุ่มกองทุน of the Monitor IPD page: Home ward, UC IP ต่างจังหวัดและสิทธิว่าง, UC IP วาริชภูมิและต่างอำเภอในจังหวัด. */
export type IpdGroup = 'inside' | 'outside' | 'homeward';
export type IpdStatus = 'paid' | 'waiting' | 'error';
export type IpdTotals = { cases: number; claim: number; adjrw2: number; rates: number[] };
export type IpdAdmission = {
  an: string; hn: string; name: string; admitDate: string; dischargeDate: string; drg: string; adjrw2: number; claim: number;
  repNet: number | null; stmTotal: number | null; status: IpdStatus; group: IpdGroup | null; errors: string[]; repNos: string[]; periods: string[];
};
export type IpdSummary = {
  rep: { cases: number; passed: number; claim: number; adjrw2: number; net: number; groups: Record<IpdGroup, IpdTotals & { net: number }> };
  stm: {
    cases: number; claim: number; adjrw2: number; total: number; salaryDeduct: number; net: number;
    byRate: Record<'inside' | 'outside', IpdTotals & { total: number }>;
    byRep: { repNo: string; period: string; cases: number; claim: number; total: number }[];
    /** `applied` is the deduction counted in the range: all of it, or (`partial`) its share by ยอดชดเชย when the range holds only part of the Statement. */
    docs: { docNo: string; period: string; salaryDeduct: number; applied: number; partial: boolean }[];
  };
  admissions: IpdAdmission[];
  /** Each admission once (REP and Statement together), and its money once: ได้รับจาก Statement, else ชดเชยสุทธิ of its newest REP. */
  people: number;
  compensation: number;
};

/** อัตราจ่ายตั้งแต่นี้ขึ้นไปเป็นผู้ป่วยต่างจังหวัดหรือสิทธิว่าง (9,600 / 10,000); ในจังหวัดคือ 8,350 / 5,100 / 3,069.02. */
export const IPD_OUTSIDE_RATE = 9600;
export const ipdGroup = (remark: string, rate: number): IpdGroup => (remark.trim().toUpperCase() === 'HOMEWARD' ? 'homeward' : rate >= IPD_OUTSIDE_RATE ? 'outside' : 'inside');
/** งวด STM: the document number without the hcode (`11093_IPUCS256810_01` → `IPUCS256810_01`). */
export const ipdPeriod = (docNo: string): string => docNo.replace(/^\d{5}_/, '');

const r2 = (value: number) => Math.round(value * 100) / 100;
const r4 = (value: number) => Math.round(value * 10_000) / 10_000;
const sum = <T>(rows: readonly T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
const uniqueSorted = (values: readonly number[]) => [...new Set(values)].sort((a, b) => a - b);
const totals = <T extends { claim: number; adjrw2: number; rate: number }>(rows: readonly T[]): IpdTotals => ({ cases: rows.length, claim: r2(sum(rows, (row) => row.claim)), adjrw2: r4(sum(rows, (row) => row.adjrw2)), rates: uniqueSorted(rows.map((row) => row.rate)) });

/**
 * The page for one range: REP and Statement rows (already filtered by วันจำหน่าย), the Statements they come from and the HOSxP
 * names by AN. An AN in a Statement is ได้รับแล้ว; otherwise a REP Error Code makes it ติด Error, else รอ Statement.
 */
export function summarizeIpd(allReps: readonly IpdRepLine[], stms: readonly IpdStmLine[], docs: readonly IpdStmDoc[], people: ReadonlyMap<string, { hn: string; name: string }>): IpdSummary {
  // An admission sent again after an error gets a new REP number; only its newest REP counts. Rows without an AN stay apart.
  const newer = (a: string, b: string) => a.length - b.length || a.localeCompare(b);
  const repByKey = new Map<string, IpdRepLine>();
  for (const line of allReps) { const key = line.an || `${line.repNo}|${line.tranId}`; const known = repByKey.get(key); if (!known || newer(line.repNo, known.repNo) >= 0) repByKey.set(key, line); }
  const reps = [...repByKey.values()];
  const groups = { inside: [] as IpdRepLine[], outside: [] as IpdRepLine[], homeward: [] as IpdRepLine[] };
  for (const line of reps) groups[ipdGroup(line.remark, line.rate)].push(line);
  const groupTotals = (rows: IpdRepLine[]) => ({ ...totals(rows), net: r2(sum(rows, (row) => row.net)) });

  const byRate = { inside: [] as IpdStmLine[], outside: [] as IpdStmLine[] };
  for (const line of stms) byRate[line.rate >= IPD_OUTSIDE_RATE ? 'outside' : 'inside'].push(line);
  const rateTotals = (rows: IpdStmLine[]) => ({ ...totals(rows), total: r2(sum(rows, (row) => row.total)) });
  const repBlocks = new Map<string, IpdStmLine[]>();
  for (const line of stms) repBlocks.set(line.repNo, [...(repBlocks.get(line.repNo) ?? []), line]);
  const docLines = new Map<string, IpdStmLine[]>();
  for (const line of stms) docLines.set(line.docNo, [...(docLines.get(line.docNo) ?? []), line]);
  const shownDocs = docs.filter((doc) => docLines.has(doc.docNo)).sort((a, b) => a.docNo.localeCompare(b.docNo)).map((doc) => {
    const lines = docLines.get(doc.docNo)!;
    const partial = lines.length < doc.cases;
    const share = partial && doc.paid > 0 ? Math.min(1, sum(lines, (line) => line.total) / doc.paid) : 1;
    return { docNo: doc.docNo, period: ipdPeriod(doc.docNo), salaryDeduct: doc.salaryDeduct, applied: r2(doc.salaryDeduct * share), partial };
  });
  const stmTotal = r2(sum(stms, (line) => line.total));
  const salaryDeduct = r2(sum(shownDocs, (doc) => doc.applied));

  const repByAn = repByKey;
  const stmByAn = new Map<string, IpdStmLine[]>();
  for (const line of stms) stmByAn.set(line.an, [...(stmByAn.get(line.an) ?? []), line]);
  const admissions = [...new Set([...repByAn.keys(), ...stmByAn.keys()])].map((key): IpdAdmission => {
    const r = repByAn.get(key);
    const an = r?.an ?? key;
    const s = stmByAn.get(key) ?? [];
    const first = s[0];
    const person = people.get(an);
    return {
      an, hn: person?.hn ?? '', name: person?.name ?? '', admitDate: r?.admitDate ?? first?.admitDate ?? '', dischargeDate: r?.dischargeDate ?? first?.dischargeDate ?? '',
      drg: r?.drg ?? '', adjrw2: r ? r.adjrw2 : r4(sum(s, (line) => line.adjrw2)), claim: r ? r.claim : r2(sum(s, (line) => line.claim)),
      repNet: r ? r.net : null, stmTotal: s.length ? r2(sum(s, (line) => line.total)) : null,
      status: s.length ? 'paid' : r?.error ? 'error' : 'waiting', group: r ? ipdGroup(r.remark, r.rate) : first ? ipdGroup('', first.rate) : null,
      errors: r?.error ? [r.error] : [], repNos: r ? [r.repNo] : [], periods: [...new Set(s.map((line) => ipdPeriod(line.docNo)))]
    };
  }).sort((a, b) => b.dischargeDate.localeCompare(a.dischargeDate) || a.an.localeCompare(b.an));

  return {
    rep: { cases: reps.length, passed: reps.filter((line) => !line.error).length, claim: r2(sum(reps, (line) => line.claim)), adjrw2: r4(sum(reps, (line) => line.adjrw2)), net: r2(sum(reps, (line) => line.net)),
      groups: { inside: groupTotals(groups.inside), outside: groupTotals(groups.outside), homeward: groupTotals(groups.homeward) } },
    stm: {
      cases: stms.length, claim: r2(sum(stms, (line) => line.claim)), adjrw2: r4(sum(stms, (line) => line.adjrw2)), total: stmTotal, salaryDeduct, net: r2(stmTotal - salaryDeduct),
      byRate: { inside: rateTotals(byRate.inside), outside: rateTotals(byRate.outside) },
      byRep: [...repBlocks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([repNo, rows]) => ({ repNo, period: [...new Set(rows.map((row) => ipdPeriod(row.docNo)))].join(', '), cases: rows.length, claim: r2(sum(rows, (row) => row.claim)), total: r2(sum(rows, (row) => row.total)) })),
      docs: shownDocs
    },
    admissions,
    people: admissions.length,
    compensation: r2(sum(admissions, (row) => row.stmTotal ?? row.repNet ?? 0))
  };
}
