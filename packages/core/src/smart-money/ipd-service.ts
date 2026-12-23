import { randomUUID } from 'node:crypto';
import { ipdUploadSchema, type AccessSubject, type IpdUpload } from '@backoffice/contracts';
import type { Database } from '@backoffice/db';
import type { HosxpConnection } from '../holidays/hosxp-settings-service';
import { ipdFileKind, parseIpdRep, parseIpdStm, type IpdRepLine, type IpdStmDoc, type IpdStmLine } from './ipd-report';
import { ipdDaily, type IpdDaily, type IpdDailyInput } from './ipd-daily';
import { ipdOverview, type IpdHosxpAdmission, type IpdOverview } from './ipd-overview';
import { summarizeIpd, type IpdSummary } from './ipd-summary';
import { canManageMoney, loadMoneyMember, moneyCan } from './money-access';
import { moneyAudit } from './money-db';

export type IpdNameReader = (connection: HosxpConnection, ans: string[]) => Promise<{ an: string; hn: string; name: string }[]>;
/** UC admissions discharged in the range, from HOSxP. */
export type IpdAdmissionReader = (connection: HosxpConnection, start: string, end: string) => Promise<IpdHosxpAdmission[]>;
/** Wards and admissions of today, still in, or discharged today or in the range, from HOSxP. */
export type IpdDailyReader = (connection: HosxpConnection, today: string, start: string, end: string) => Promise<IpdDailyInput>;
/** `names` says whether HOSxP (names, HN and the UC admissions of the overview) could be read; the money figures show either way. */
export type IpdLoad = { ok: true; summary: IpdSummary; overview: IpdOverview; daily: IpdDaily | null; updatedAt: string | null; names: 'ok' | 'not-configured' | 'failed' } | { ok: false; code: 'FORBIDDEN' };
export type IpdUploadResult =
  | { ok: true; kind: 'rep' | 'stm'; rows: number; replaced: boolean }
  | { ok: false; code: 'FORBIDDEN' }
  | { ok: false; code: 'INVALID_REPORT'; message: string };

const NOT_IPD = 'ไฟล์นี้ไม่ใช่ REP ผู้ป่วยใน (eclaim_…_IP_…) หรือ Statement ผู้ป่วยใน (STM_…_IPUCS…)';
const CHUNK = 500;
const r2 = (value: number) => Math.round(value * 100) / 100;
const r4 = (value: number) => Math.round(value * 10_000) / 10_000;
const chunks = <T>(items: readonly T[]) => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, at) => items.slice(at * CHUNK, at * CHUNK + CHUNK));
const marks = (count: number, mark: string) => Array.from({ length: count }, () => mark).join(', ');
const instant = (value: Date | string) => (value instanceof Date ? value.toISOString() : new Date(`${String(value).replace(' ', 'T')}Z`).toISOString());
const isoDay = (value: unknown) => (value === null || value === undefined ? '' : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));
const cut = (value: string, length: number) => value.slice(0, length);
const errorCode = (error: unknown) => (typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : 'UNKNOWN');

/**
 * Monitor IPD: IP e-Claim REP (Detail) and IPUCS Statement rows stored with numbers, codes, AN and dates only, read back by
 * วันจำหน่าย and matched by AN; names and HN come live from HOSxP. A file imported again replaces its REP numbers (REP) or its
 * document (Statement). `money.manage` uploads; managers and members given the `ipd` page read. Audit carries kind and counts.
 */
export class IpdService {
  constructor(
    private readonly database: Database,
    private readonly resolveConnection: () => Promise<HosxpConnection | null>,
    private readonly nameReader: IpdNameReader,
    private readonly admissionReader: IpdAdmissionReader,
    private readonly dailyReader: IpdDailyReader,
    private readonly createId: () => string = randomUUID
  ) {}

  async upload(subject: AccessSubject, input: IpdUpload): Promise<IpdUploadResult> {
    if (!subject.personId || !canManageMoney(subject)) return { ok: false, code: 'FORBIDDEN' };
    const { sheets } = ipdUploadSchema.parse(input);
    const kind = ipdFileKind(sheets);
    if (!kind) return { ok: false, code: 'INVALID_REPORT', message: NOT_IPD };
    const actor = subject.personId;
    if (kind === 'rep') {
      const parsed = parseIpdRep(sheets);
      if (!parsed.ok) return { ok: false, code: 'INVALID_REPORT', message: parsed.message };
      if (parsed.lines.length === 0) return { ok: false, code: 'INVALID_REPORT', message: 'ไม่พบรายการในชีต Detail' };
      const lines = [...new Map(parsed.lines.map((line) => [`${line.repNo}|${line.tranId}`, line])).values()];
      const repNos = [...new Set(lines.map((line) => line.repNo))];
      return this.database.transaction(async (database) => {
        const known = await database.query<{ n: number }>(`SELECT COUNT(*) AS n FROM money_ipd_rep WHERE rep_no IN (${marks(repNos.length, '?')}) FOR UPDATE`, repNos);
        const replaced = Number(known[0]?.n ?? 0) > 0;
        await database.execute(`DELETE FROM money_ipd_rep WHERE rep_no IN (${marks(repNos.length, '?')})`, repNos);
        for (const part of chunks(lines)) {
          await database.execute(
            `INSERT INTO money_ipd_rep (rep_no, tran_id, an, admit_date, discharge_date, drg, adjrw2, rate, claim, net, error_code, fund, inscl, remark, uploaded_at, uploaded_by) VALUES ${marks(part.length, '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?)')}`,
            part.flatMap((line) => [cut(line.repNo, 30), cut(line.tranId, 30), cut(line.an, 20), line.admitDate || null, line.dischargeDate || null, cut(line.drg, 10), r4(line.adjrw2), r2(line.rate), r2(line.claim), r2(line.net), cut(line.error, 100), cut(line.fund, 30), cut(line.inscl, 10), cut(line.remark, 100), actor])
          );
        }
        await moneyAudit(database, this.createId, actor, 'money.ipd.upload', 'module', 'smart-money', { kind, rows: lines.length, replaced });
        return { ok: true as const, kind, rows: lines.length, replaced };
      });
    }
    const parsed = parseIpdStm(sheets);
    if (!parsed.ok) return { ok: false, code: 'INVALID_REPORT', message: parsed.message };
    if (parsed.lines.length === 0) return { ok: false, code: 'INVALID_REPORT', message: 'ไม่พบรายการในชีตรายละเอียดของ Statement' };
    const lines = [...new Map(parsed.lines.map((line) => [`${line.kind}|${line.repNo}|${line.an}`, line])).values()];
    const { doc } = parsed;
    return this.database.transaction(async (database) => {
      const known = await database.query<{ doc_no: string }>('SELECT doc_no FROM money_ipd_stm_doc WHERE doc_no = ? FOR UPDATE', [doc.docNo]);
      const replaced = known.length > 0;
      await database.execute('DELETE FROM money_ipd_stm WHERE doc_no = ?', [doc.docNo]);
      await database.execute('DELETE FROM money_ipd_stm_doc WHERE doc_no = ?', [doc.docNo]);
      await database.execute('INSERT INTO money_ipd_stm_doc (doc_no, cases, adjrw2, paid, salary_deduct, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?)', [cut(doc.docNo, 40), Math.round(doc.cases), r4(doc.adjrw2), r2(doc.paid), r2(doc.salaryDeduct), actor]);
      for (const part of chunks(lines)) {
        await database.execute(
          `INSERT INTO money_ipd_stm (doc_no, kind, rep_no, an, tran_id, admit_date, discharge_date, inscl, claim, adjrw2, rate, salary, paid, total, uploaded_at, uploaded_by) VALUES ${marks(part.length, '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?)')}`,
          part.flatMap((line) => [cut(line.docNo, 40), line.kind, cut(line.repNo, 30), cut(line.an, 20), cut(line.tranId, 30), line.admitDate || null, line.dischargeDate || null, cut(line.inscl, 10), r2(line.claim), r4(line.adjrw2), r2(line.rate), r2(line.salary), r2(line.paid), r2(line.total), actor])
        );
      }
      await moneyAudit(database, this.createId, actor, 'money.ipd.upload', 'module', 'smart-money', { kind, rows: lines.length, replaced });
      return { ok: true as const, kind, rows: lines.length, replaced };
    });
  }

  /** The page for one range of วันจำหน่าย: REP and Statement rows, the Statements they belong to, and from HOSxP the UC admissions and names. */
  async load(subject: AccessSubject, start: string, end: string, today: string = end): Promise<IpdLoad> {
    if (!subject.personId) return { ok: false, code: 'FORBIDDEN' };
    if (!canManageMoney(subject) && !moneyCan(await loadMoneyMember(this.database, subject.personId), false, 'ipd')) return { ok: false, code: 'FORBIDDEN' };
    type RepRaw = { rep_no: string; tran_id: string; an: string; admit_date: unknown; discharge_date: unknown; drg: string; adjrw2: unknown; rate: unknown; claim: unknown; net: unknown; error_code: string; fund: string; inscl: string; remark: string };
    type StmRaw = { doc_no: string; kind: string; rep_no: string; an: string; tran_id: string; admit_date: unknown; discharge_date: unknown; inscl: string; claim: unknown; adjrw2: unknown; rate: unknown; salary: unknown; paid: unknown; total: unknown };
    type DocRaw = { doc_no: string; cases: unknown; adjrw2: unknown; paid: unknown; salary_deduct: unknown };
    const reps = (await this.database.query<RepRaw>('SELECT * FROM money_ipd_rep WHERE discharge_date BETWEEN ? AND ?', [start, end])).map((row): IpdRepLine => ({
      repNo: row.rep_no, tranId: row.tran_id, an: row.an, admitDate: isoDay(row.admit_date), dischargeDate: isoDay(row.discharge_date), drg: row.drg, adjrw2: Number(row.adjrw2), rate: Number(row.rate),
      claim: Number(row.claim), net: Number(row.net), error: row.error_code, fund: row.fund, inscl: row.inscl, remark: row.remark
    }));
    const stms = (await this.database.query<StmRaw>('SELECT * FROM money_ipd_stm WHERE discharge_date BETWEEN ? AND ?', [start, end])).map((row): IpdStmLine => ({
      docNo: row.doc_no, kind: row.kind === 'appeal' ? 'appeal' : 'normal', repNo: row.rep_no, tranId: row.tran_id, an: row.an, admitDate: isoDay(row.admit_date), dischargeDate: isoDay(row.discharge_date),
      inscl: row.inscl, claim: Number(row.claim), adjrw2: Number(row.adjrw2), rate: Number(row.rate), salary: Number(row.salary), paid: Number(row.paid), total: Number(row.total)
    }));
    const docNos = [...new Set(stms.map((line) => line.docNo))];
    const docs: IpdStmDoc[] = [];
    for (const part of chunks(docNos)) {
      for (const row of await this.database.query<DocRaw>(`SELECT * FROM money_ipd_stm_doc WHERE doc_no IN (${marks(part.length, '?')})`, part)) {
        docs.push({ docNo: row.doc_no, cases: Number(row.cases), adjrw2: Number(row.adjrw2), paid: Number(row.paid), salaryDeduct: Number(row.salary_deduct) });
      }
    }
    const ans = [...new Set([...reps.map((line) => line.an), ...stms.map((line) => line.an)])].filter(Boolean);
    const people = new Map<string, { hn: string; name: string }>();
    let hosxp: IpdHosxpAdmission[] = [];
    let names: 'ok' | 'not-configured' | 'failed' = 'ok';
    let daily: IpdDaily | null = null;
    try {
      const connection = await this.resolveConnection();
      if (!connection) names = 'not-configured';
      else {
        // ภาพรวมประจำวัน is extra: when it cannot be read, the rest of the page still shows.
        try { daily = ipdDaily(await this.dailyReader(connection, today, start, end), today); } catch (error) { console.error('[smart-money] ipd HOSxP daily read failed', errorCode(error)); }
        hosxp = await this.admissionReader(connection, start, end);
        for (const row of hosxp) people.set(row.an, { hn: row.hn, name: row.name });
        const missing = ans.filter((an) => !people.has(an));
        if (missing.length) for (const row of await this.nameReader(connection, missing)) people.set(row.an, { hn: row.hn, name: row.name });
      }
    } catch (error) {
      // The driver's message can name the host and user, so only its code is logged.
      console.error('[smart-money] ipd HOSxP read failed', errorCode(error));
      names = 'failed';
      hosxp = [];
    }
    const latest = await this.database.query<{ at: Date | string | null }>('SELECT MAX(uploaded_at) AS at FROM (SELECT uploaded_at FROM money_ipd_rep UNION ALL SELECT uploaded_at FROM money_ipd_stm_doc) uploads');
    const at = latest[0]?.at ?? null;
    const summary = summarizeIpd(reps, stms, docs, people);
    return { ok: true, summary, overview: ipdOverview(summary.admissions, hosxp, names), daily, updatedAt: at ? instant(at) : null, names };
  }
}
