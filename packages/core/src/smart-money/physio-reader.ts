import { createDatabase, type Database } from '@backoffice/db';
import { hosxpConnectionUrl } from '../holidays/hosxp-settings-service';
import { isReadOnlySelect, withReadOnlyFallback } from './hosxp-read-only';
import type { PhysioReader } from './physio-service';
import type { PhysioAppointments, PhysioItem, PhysioVisit } from './physio-summary';
import { fixThaiText } from './thai-text';

/** แผนก (`ovst.main_dep`, `oapp.depcode`) of งานกายภาพบำบัด at โรงพยาบาลวาริชภูมิ. */
export const PHYSIO_DEPCODE = '015';

/** vn of แผนก 015 in the range. */
const VN_SUBQUERY = 'SELECT ov.vn FROM ovst ov WHERE ov.vstdate BETWEEN ? AND ? AND ov.main_dep = ?';

export const PHYSIO_SQL = {
  visits: `
    SELECT o.vn, o.hn, o.vstdate, o.vsttime, o.an, o.pttype, pt.name AS pttype_name, pt.hipdata_code,
           d.name AS doctor_name, CONCAT(p.pname, p.fname, ' ', p.lname) AS patient_name,
           dx.icd10 AS pdx, i1.name AS pdx_name, i3.name AS pdx_group_name
      FROM ovst o
      LEFT JOIN pttype pt ON pt.pttype = o.pttype
      LEFT JOIN doctor d ON d.code = o.doctor
      LEFT JOIN patient p ON p.hn = o.hn
      LEFT JOIN (SELECT dg.vn, MIN(dg.icd10) AS icd10 FROM ovstdiag dg WHERE dg.diagtype = '1' AND dg.vn IN (${VN_SUBQUERY}) GROUP BY dg.vn) dx ON dx.vn = o.vn
      LEFT JOIN icd101 i1 ON i1.code = dx.icd10
      LEFT JOIN icd101 i3 ON i3.code = LEFT(dx.icd10, 3)
     WHERE o.vstdate BETWEEN ? AND ? AND o.main_dep = ?
     ORDER BY o.vstdate, o.vsttime, o.vn`,
  items: `
    SELECT o.vn, o.icode, o.income,
           MAX(i.name) AS income_name,
           MAX(COALESCE(d.name, n.name)) AS item_name,
           MAX(CASE WHEN d.icode IS NULL THEN 0 ELSE 1 END) AS is_drug,
           SUM(o.qty) AS qty,
           SUM(o.sum_price) AS amount
      FROM opitemrece o
      LEFT JOIN income i ON i.income = o.income
      LEFT JOIN drugitems d ON d.icode = o.icode
      LEFT JOIN nondrugitems n ON n.icode = o.icode
     WHERE o.vn IN (${VN_SUBQUERY})
     GROUP BY o.vn, o.icode, o.income`,
  returning: `
    SELECT DISTINCT r.hn
      FROM ovst r
     WHERE r.main_dep = ? AND r.vstdate < ?
       AND r.hn IN (SELECT c.hn FROM ovst c WHERE c.vstdate BETWEEN ? AND ? AND c.main_dep = ?)`,
  previous: 'SELECT COUNT(*) AS visits FROM ovst pv WHERE pv.vstdate BETWEEN ? AND ? AND pv.main_dep = ?',
  appointments: `
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN EXISTS (SELECT 1 FROM ovst v WHERE v.hn = a.hn AND v.vstdate = a.nextdate) THEN 0 ELSE 1 END) AS missed
      FROM oapp a
     WHERE a.depcode = ? AND a.nextdate BETWEEN ? AND ?`
} as const;

type Query = { sql: string; params: string[] };
const shift = (date: string, days: number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const dayCount = (start: string, end: string) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;

/** The same number of days just before the range, for "เทียบช่วงก่อน". */
export function physioPreviousRange(start: string, end: string): { start: string; end: string } {
  const last = shift(start, -1);
  return { start: shift(last, -(dayCount(start, end) - 1)), end: last };
}

/** Every SQL with its bound parameters; the department code and dates are never inlined. Appointments stop at yesterday: today's may still come. */
export function physioQueries(start: string, end: string, today: string): Record<keyof typeof PHYSIO_SQL, Query> {
  const dep = PHYSIO_DEPCODE;
  const previous = physioPreviousRange(start, end);
  const yesterday = shift(today, -1);
  return {
    visits: { sql: PHYSIO_SQL.visits, params: [start, end, dep, start, end, dep] },
    items: { sql: PHYSIO_SQL.items, params: [start, end, dep] },
    returning: { sql: PHYSIO_SQL.returning, params: [dep, start, start, end, dep] },
    previous: { sql: PHYSIO_SQL.previous, params: [previous.start, previous.end, dep] },
    appointments: { sql: PHYSIO_SQL.appointments, params: [dep, start, end < yesterday ? end : yesterday] }
  };
}

type Raw = Record<string, unknown>;
const plain = (value: unknown) => (value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value));
const text = (value: unknown) => fixThaiText(plain(value)).trim();
const run = (tx: Database, { sql, params }: Query) => {
  if (!isReadOnlySelect(sql)) throw new Error('physio: only SELECT is allowed');
  return tx.query<Raw>(sql, params);
};

/**
 * Visits, charge lines, returning HNs and the previous count in one READ ONLY transaction; then appointments (`oapp`, up to yesterday) on their own,
 * so a HOSxP without that table, column or grant still shows the page with "รอข้อมูล". The URL holds the password and is never logged.
 */
export const readPhysio: PhysioReader = async (connection, start, end, today) => {
  const q = physioQueries(start, end, today);
  const hosxp = createDatabase(hosxpConnectionUrl(connection));
  try {
    const main = await withReadOnlyFallback(hosxp, async (tx) => ({
      visits: await run(tx, q.visits), items: await run(tx, q.items), returning: await run(tx, q.returning), previous: await run(tx, q.previous)
    }));
    let appointments: PhysioAppointments = null;
    if (start < today) {
      try {
        const [row] = await withReadOnlyFallback(hosxp, (tx) => run(tx, q.appointments));
        appointments = { total: Number(row?.total ?? 0), missed: Number(row?.missed ?? 0) };
      } catch (error) {
        console.error('[smart-money] physio appointments not read', plain((error as { code?: unknown } | null)?.code) || 'UNKNOWN');
      }
    } else appointments = { total: 0, missed: 0 };
    return {
      visits: main.visits.map((row): PhysioVisit => {
        const pdx = plain(row.pdx).trim().toUpperCase();
        return {
          vn: plain(row.vn), hn: plain(row.hn), date: plain(row.vstdate).slice(0, 10), time: plain(row.vsttime), an: plain(row.an), pttype: plain(row.pttype),
          pttypeName: text(row.pttype_name), hipdata: plain(row.hipdata_code), doctorName: text(row.doctor_name), patientName: text(row.patient_name),
          pdx, pdxName: text(row.pdx_name), pdxGroup: pdx.slice(0, 3), pdxGroupName: text(row.pdx_group_name)
        };
      }),
      items: main.items.map((row): PhysioItem => ({
        vn: plain(row.vn), icode: plain(row.icode), income: plain(row.income), incomeName: text(row.income_name), itemName: text(row.item_name),
        isDrug: Number(row.is_drug) === 1, qty: Number(row.qty ?? 0), amount: Number(row.amount ?? 0)
      })),
      returningHns: main.returning.map((row) => plain(row.hn)),
      previousVisits: Number(main.previous[0]?.visits ?? 0),
      appointments
    };
  } finally { await hosxp.close(); }
};
