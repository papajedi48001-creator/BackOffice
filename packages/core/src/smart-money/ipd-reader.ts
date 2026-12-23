import { createDatabase } from '@backoffice/db';
import { hosxpConnectionUrl, type HosxpConnection } from '../holidays/hosxp-settings-service';
import { isReadOnlySelect, withReadOnlyFallback } from './hosxp-read-only';
import type { IpdDailyInput } from './ipd-daily';
import { IPD_UC_HIPDATA, type IpdHosxpAdmission } from './ipd-overview';
import type { IpdAdmissionReader, IpdNameReader } from './ipd-service';
import { fixThaiText } from './thai-text';

const CHUNK = 500;

/** HN and ชื่อ-สกุล of each AN (`ipt` → `patient`); the ANs are bound, never inlined. */
export function ipdNameQuery(ans: readonly string[]): { sql: string; params: string[] } {
  const sql = `
    SELECT i.an, i.hn, CONCAT_WS(' ', p.pname, p.fname, p.lname) AS patient_name
      FROM ipt i
      LEFT JOIN patient p ON p.hn = i.hn
     WHERE i.an IN (${ans.map(() => '?').join(', ')})`;
  return { sql, params: [...ans] };
}

/** สิทธิ UC ผู้ป่วยใน (`ipt.pttype` → `pttype.hipdata_code`) discharged in the range, with HN, ชื่อ-สกุล and จังหวัดตามที่อยู่; dates are bound. */
export function ipdAdmissionQuery(start: string, end: string): { sql: string; params: string[] } {
  const sql = `
    SELECT i.an, i.hn, i.dchdate, p.chwpart, CONCAT_WS(' ', p.pname, p.fname, p.lname) AS patient_name
      FROM ipt i
      JOIN pttype pt ON pt.pttype = i.pttype
      LEFT JOIN patient p ON p.hn = i.hn
     WHERE i.dchdate BETWEEN ? AND ?
       AND pt.hipdata_code IN (${IPD_UC_HIPDATA.map(() => '?').join(', ')})`;
  return { sql, params: [start, end, ...IPD_UC_HIPDATA] };
}

/** ภาพรวมผู้ป่วยในประจำวัน: every ward with its beds, and each admission admitted today, still in, or discharged today or in the range. */
export function ipdDailyQueries(today: string, start: string, end: string) {
  return {
    wards: { sql: 'SELECT ward, name, bedcount, ward_active FROM ward', params: [] as string[] },
    patients: {
      sql: `
    SELECT i.an, i.ward, i.regdate, i.dchdate, i.dchtype, i.ipt_summary_status_id, p.chwpart
      FROM ipt i
      LEFT JOIN patient p ON p.hn = i.hn
     WHERE i.regdate = ? OR i.dchdate = ? OR i.dchdate IS NULL OR i.dchdate BETWEEN ? AND ?`,
      params: [today, today, start, end]
    }
  };
}

type Raw = Record<string, unknown>;
const plain = (value: unknown) => (value === null || value === undefined ? '' : String(value));
const day = (value: unknown) => (value instanceof Date ? value.toISOString() : plain(value)).slice(0, 10);

/** Names for Monitor IPD, in READ ONLY transactions on HOSxP, 500 ANs at a time. The URL holds the password, so it is never logged. */
export const readIpdNames: IpdNameReader = async (connection, ans) => {
  if (ans.length === 0) return [];
  const hosxp = createDatabase(hosxpConnectionUrl(connection));
  try {
    const out: { an: string; hn: string; name: string }[] = [];
    for (let at = 0; at < ans.length; at += CHUNK) {
      const { sql, params } = ipdNameQuery(ans.slice(at, at + CHUNK));
      if (!isReadOnlySelect(sql)) throw new Error('ipd: only SELECT is allowed');
      const rows = await withReadOnlyFallback(hosxp, (tx) => tx.query<Raw>(sql, params));
      for (const row of rows) out.push({ an: plain(row.an), hn: plain(row.hn), name: fixThaiText(plain(row.patient_name)).trim() });
    }
    return out;
  } finally { await hosxp.close(); }
};

/** UC admissions for the Monitor IPD overview, in one READ ONLY transaction on HOSxP. */
export const readIpdAdmissions: IpdAdmissionReader = async (connection, start, end) => {
  const hosxp = createDatabase(hosxpConnectionUrl(connection));
  try {
    const { sql, params } = ipdAdmissionQuery(start, end);
    if (!isReadOnlySelect(sql)) throw new Error('ipd: only SELECT is allowed');
    const rows = await withReadOnlyFallback(hosxp, (tx) => tx.query<Raw>(sql, params));
    return rows.map((row): IpdHosxpAdmission => ({ an: plain(row.an), hn: plain(row.hn), name: fixThaiText(plain(row.patient_name)).trim(), dischargeDate: day(row.dchdate), province: plain(row.chwpart).trim() }));
  } finally { await hosxp.close(); }
};

/** ภาพรวมผู้ป่วยในประจำวัน, in READ ONLY transactions on HOSxP. */
export const readIpdDaily = async (connection: HosxpConnection, today: string, start: string, end: string): Promise<IpdDailyInput> => {
  const hosxp = createDatabase(hosxpConnectionUrl(connection));
  try {
    const { wards, patients } = ipdDailyQueries(today, start, end);
    for (const q of [wards, patients]) if (!isReadOnlySelect(q.sql)) throw new Error('ipd: only SELECT is allowed');
    const wardRows = await withReadOnlyFallback(hosxp, (tx) => tx.query<Raw>(wards.sql, wards.params));
    const patientRows = await withReadOnlyFallback(hosxp, (tx) => tx.query<Raw>(patients.sql, patients.params));
    return {
      wards: wardRows.map((row) => ({ ward: plain(row.ward), name: fixThaiText(plain(row.name)).trim(), beds: Number(row.bedcount) || 0, active: plain(row.ward_active).trim().toUpperCase() !== 'N' })),
      patients: patientRows.map((row) => ({ an: plain(row.an), ward: plain(row.ward), province: plain(row.chwpart).trim(), regdate: day(row.regdate), dchdate: day(row.dchdate), dchtype: plain(row.dchtype), summary: plain(row.ipt_summary_status_id) }))
    };
  } finally { await hosxp.close(); }
};
