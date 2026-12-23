import { IPD_HOME_PROVINCE } from './ipd-overview';

/** A HOSxP admission for the daily view: `summary` is `ipt.ipt_summary_status_id`, `dchdate` blank while still admitted. */
export type IpdDailyPatient = { an: string; ward: string; province: string; regdate: string; dchdate: string; dchtype: string; summary: string };
export type IpdDailyWard = { ward: string; name: string; beds: number; active: boolean };
export type IpdDailyInput = { wards: IpdDailyWard[]; patients: IpdDailyPatient[] };
export type IpdDaily = {
  today: string;
  admit: { total: number; inside: number; outside: number; homeward: number };
  discharge: { total: number; normal: number; refer: number; homeward: number };
  /** `inBeds` and `beds` leave out Home ward, whose patients stay at home. */
  active: { total: number; inBeds: number; beds: number; free: number };
  /** Charts of today's discharges, and charts of the range still not summarized more than 14 days after discharge. */
  chart: { total: number; done: number; pending: number; overdue: number };
  wards: { ward: string; name: string; total: number; done: number; pending: number; overdue: number }[];
};

/** วันที่ให้แพทย์สรุปชาร์ตหลังจำหน่าย ก่อนนับว่าเกินกำหนด. */
export const IPD_CHART_DAYS = 14;
/** `dchtype` 4 = By transfer (ส่งต่อ Refer). */
export const IPD_REFER_DCHTYPE = '4';
/** A ward named Home ward / โฮมวอร์ด. */
export const ipdIsHomeWard = (name: string) => /home\s*-?\s*ward|โฮม\s*วอร์ด/i.test(name);
/**
 * `ipt_summary_status`: 1 รอแพทย์สรุป Chart, 2 รอเวชระเบียนลงรหัส, 3 สรุป Chart แล้ว, 4 ลงรหัสโรคแล้ว, 99 คืน Chart แล้ว.
 * The doctor has summarized from 2 on; blank or 1 is still waiting.
 */
export const ipdSummaryDone = (status: string) => { const id = Number(status.trim()); return Number.isFinite(id) && id >= 2; };

const DAY = 86_400_000;
const age = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/**
 * ภาพรวมผู้ป่วยในประจำวัน from HOSxP: today's admissions by ในจังหวัด / ต่างจังหวัด / Home ward, today's discharges by type,
 * patients still in against the beds of active wards, and doctors' chart summaries (today and by ward for the charts given).
 */
export function ipdDaily({ wards, patients }: IpdDailyInput, today: string): IpdDaily {
  const wardOf = new Map(wards.map((w) => [w.ward, w]));
  const home = (p: IpdDailyPatient) => ipdIsHomeWard(wardOf.get(p.ward)?.name ?? '');
  const admits = patients.filter((p) => p.regdate === today);
  const discharged = patients.filter((p) => p.dchdate === today);
  const inside = patients.filter((p) => !p.dchdate);
  const beds = wards.filter((w) => w.active && !ipdIsHomeWard(w.name)).reduce((sum, w) => sum + w.beds, 0);
  const inBeds = inside.filter((p) => !home(p)).length;
  const charts = patients.filter((p) => p.dchdate && p.dchdate <= today);
  const late = (p: IpdDailyPatient) => !ipdSummaryDone(p.summary) && age(p.dchdate, today) > IPD_CHART_DAYS;
  const byWard = new Map<string, IpdDailyPatient[]>();
  for (const p of charts) byWard.set(p.ward, [...(byWard.get(p.ward) ?? []), p]);
  return {
    today,
    admit: {
      total: admits.length, homeward: admits.filter(home).length,
      inside: admits.filter((p) => !home(p) && p.province.trim() === IPD_HOME_PROVINCE).length,
      outside: admits.filter((p) => !home(p) && p.province.trim() !== IPD_HOME_PROVINCE).length
    },
    discharge: {
      total: discharged.length, homeward: discharged.filter(home).length,
      refer: discharged.filter((p) => !home(p) && p.dchtype.trim() === IPD_REFER_DCHTYPE).length,
      normal: discharged.filter((p) => !home(p) && p.dchtype.trim() !== IPD_REFER_DCHTYPE).length
    },
    active: { total: inside.length, inBeds, beds, free: Math.max(0, beds - inBeds) },
    chart: { total: discharged.length, done: discharged.filter((p) => ipdSummaryDone(p.summary)).length, pending: discharged.filter((p) => !ipdSummaryDone(p.summary)).length, overdue: charts.filter(late).length },
    wards: [...byWard.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ward, rows]) => ({
      ward, name: wardOf.get(ward)?.name ?? ward, total: rows.length, done: rows.filter((p) => ipdSummaryDone(p.summary)).length,
      pending: rows.filter((p) => !ipdSummaryDone(p.summary) && !late(p)).length, overdue: rows.filter(late).length
    }))
  };
}
