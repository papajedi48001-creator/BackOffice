/**
 * monitor กายภาพบำบัด: visits of แผนก 015 read live from HOSxP, summed the way the แพทย์แผนไทย page sums its visits (สิทธิ groups,
 * IPD, นอกเวลา, ปีงบ) plus the dashboard numbers (top diagnoses, workload, equipment, payer mix).
 */

import { TTM_RIGHT_GROUPS, type TtmRightGroup } from '@backoffice/contracts';
import { isTtmAfterHours, ttmFiscalYear, ttmRightGroup, type TtmRules } from './ttm-rules';

/** One `ovst` row of แผนก 015 with its สิทธิ, ผู้ให้บริการ, patient and main diagnosis (3-character ICD-10 group too). */
export type PhysioVisit = {
  vn: string; hn: string; date: string; time: string; an: string; pttype: string; pttypeName: string; hipdata: string; doctorName: string;
  patientName: string; pdx: string; pdxName: string; pdxGroup: string; pdxGroupName: string;
};
/** One `opitemrece` line of a visit, summed by vn, icode and income. */
export type PhysioItem = { vn: string; icode: string; income: string; incomeName: string; itemName: string; isDrug: boolean; qty: number; amount: number };
/** นัดหมายของแผนก (`oapp`) up to today and how many had no visit that day; null when HOSxP could not be read for it. */
export type PhysioAppointments = { total: number; missed: number } | null;
/** Everything one range needs: visits, their lines, HNs seen before the range, the previous range's visit count and appointments. */
export type PhysioData = { visits: PhysioVisit[]; items: PhysioItem[]; returningHns: string[]; previousVisits: number; appointments: PhysioAppointments };
export type PhysioRules = Pick<TtmRules, 'rightMap' | 'afterHoursFrom'>;

export type PhysioItemKind = 'drug' | 'opd_fee' | 'modality' | 'manual';
export type PhysioPeopleRow = { patients: number; procedure: number; drug: number; total: number };
export type PhysioGroupRow = PhysioPeopleRow & { key: TtmRightGroup; name: string };
export type PhysioPayerRow = { key: TtmRightGroup; name: string; patients: number; amount: number };
export type PhysioDiagnosisRow = { code: string; name: string; patients: number };
export type PhysioStaffRow = { name: string; visits: number; days: number; perDay: number; manualPerDay: number; modalityPerDay: number };
export type PhysioEquipmentKey = 'ultrasound' | 'shockwave' | 'traction';
export type PhysioEquipmentRow = { key: PhysioEquipmentKey; name: string; visits: number; percent: number; level: 'High' | 'Mid' | 'Normal' };
export type PhysioPeriodType = 'day' | 'month' | 'fy';
export type PhysioPeriodRow = { key: string; visits: number; patients: number; procedure: number; drug: number; total: number };
export type PhysioTallyRow = { name: string; visits: number; patients: number };
export type PhysioItemRow = { icode: string; name: string; kind: PhysioItemKind; visits: number; qty: number; amount: number };
export type PhysioVisitRow = {
  vn: string; hn: string; date: string; time: string; patientName: string; pttype: string; pttypeName: string; right: TtmRightGroup; rightName: string;
  ipd: boolean; afterHours: boolean; diagnosis: string; doctorName: string; procedure: number; drug: number; total: number;
};
export type PhysioSummary = {
  visits: number; patients: number; newPatients: number; oldPatients: number; ipdVisits: number; opdVisits: number; afterHoursVisits: number;
  /** % change in visits from the same-length range before; null when that range had none. */
  change: number | null;
  noShow: { total: number; missed: number; rate: number } | null;
  topDiagnoses: PhysioDiagnosisRow[];
  workload: { perPersonPerDay: number; manualShare: number; modalityShare: number; staff: PhysioStaffRow[] };
  equipment: PhysioEquipmentRow[];
  payers: PhysioPayerRow[];
  totals: { procedure: number; drug: number; grand: number };
  all: PhysioPeopleRow; ipd: PhysioPeopleRow; afterHours: PhysioPeopleRow; groups: PhysioGroupRow[];
  periods: Record<PhysioPeriodType, PhysioPeriodRow[]>;
  doctors: PhysioTallyRow[]; items: PhysioItemRow[]; visitList: PhysioVisitRow[];
};

/** Thai words match anywhere; Latin words only at the start of a word, so "tens" is not found in "Extension exercise" ("shock" still finds "Shockwave"). */
const hasAny = (text: string, words: readonly string[]) => { const lower = text.toLowerCase(); return words.some((word) => (/^[a-z ]+$/.test(word) ? new RegExp(`(^|[^a-z])${word}`).test(lower) : lower.includes(word))); };
const OPD_FEE_WORDS = ['ค่าบริการผู้ป่วยนอก', 'ค่าบริการทางการแพทย์'];
const MODALITY_WORDS = ['ultrasound', 'อัลตร้า', 'อัลตรา', 'shock', 'ช็อก', 'ช็อค', 'traction', 'ดึงคอ', 'ดึงหลัง', 'ดึงเอว', 'hot pack', 'hotpack', 'แผ่นร้อน', 'ประคบร้อน', 'cold pack', 'ประคบเย็น', 'tens', 'กระตุ้นไฟฟ้า', 'electrical', 'laser', 'เลเซอร์', 'swd', 'short wave', 'shortwave', 'คลื่นสั้น', 'infrared', 'อินฟราเรด', 'paraffin', 'พาราฟิน'];
/** The three gauges, each by words in the item name. */
export const PHYSIO_EQUIPMENT: readonly (readonly [PhysioEquipmentKey, string, readonly string[]])[] = [
  ['ultrasound', 'Ultrasound', ['ultrasound', 'อัลตร้า', 'อัลตรา']],
  ['shockwave', 'Shockwave', ['shock', 'ช็อก', 'ช็อค']],
  ['traction', 'Traction', ['traction', 'ดึงคอ', 'ดึงหลัง', 'ดึงเอว']]
];

/** ยา/เวชภัณฑ์, ค่าบริการผู้ป่วยนอก, Modality (เครื่องมือ) or Manual Therapy (every other non-drug line). */
export function physioItemKind(item: Pick<PhysioItem, 'isDrug' | 'itemName'>): PhysioItemKind {
  if (item.isDrug) return 'drug';
  if (hasAny(item.itemName, OPD_FEE_WORDS)) return 'opd_fee';
  return hasAny(item.itemName, MODALITY_WORDS) ? 'modality' : 'manual';
}

const round = (value: number, digits = 1) => { const scale = 10 ** digits; return Math.round(value * scale) / scale; };
const byKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const GROUP_KEYS = Object.keys(TTM_RIGHT_GROUPS) as TtmRightGroup[];
type Money = { procedure: number; drug: number };
type People = { hns: Set<string>; procedure: number; drug: number };
const blankPeople = (): People => ({ hns: new Set(), procedure: 0, drug: 0 });
const addPeople = (bucket: People, hn: string, money: Money) => { bucket.hns.add(hn); bucket.procedure += money.procedure; bucket.drug += money.drug; };
const peopleRow = (bucket: People): PhysioPeopleRow => ({ patients: bucket.hns.size, procedure: bucket.procedure, drug: bucket.drug, total: bucket.procedure + bucket.drug });

/** The page's numbers for one range. Lines of a vn that is not a แผนก 015 visit are left out; people are distinct HNs. */
export function summarizePhysio(data: PhysioData, rules: PhysioRules): PhysioSummary {
  const visits = [...data.visits].sort((a, b) => byKey(a.date, b.date) || byKey(a.time, b.time) || byKey(a.vn, b.vn));
  const byVn = new Map(visits.map((visit) => [visit.vn, visit]));
  const lines = new Map<string, PhysioItem[]>();
  for (const line of data.items) if (byVn.has(line.vn)) lines.set(line.vn, [...(lines.get(line.vn) ?? []), line]);

  const hns = new Set(visits.map((visit) => visit.hn));
  const returning = new Set(data.returningHns);
  const oldPatients = [...hns].filter((hn) => returning.has(hn)).length;

  const all = blankPeople(); const ipd = blankPeople(); const after = blankPeople();
  const groups = new Map(GROUP_KEYS.map((key) => [key, blankPeople()]));
  const periods: Record<PhysioPeriodType, Map<string, { visits: number; people: People }>> = { day: new Map(), month: new Map(), fy: new Map() };
  const doctors = new Map<string, { visits: number; hns: Set<string>; days: Set<string>; manual: number; modality: number }>();
  const items = new Map<string, PhysioItemRow & { vns: Set<string> }>();
  const diagnoses = new Map<string, { name: string; hns: Set<string> }>();
  const equipment = new Map<PhysioEquipmentKey, number>(PHYSIO_EQUIPMENT.map(([key]) => [key, 0]));
  let ipdVisits = 0; let afterHoursVisits = 0; let manualLines = 0; let modalityLines = 0;
  const visitList: PhysioVisitRow[] = [];

  for (const visit of visits) {
    const visitLines = lines.get(visit.vn) ?? [];
    const money: Money = { procedure: 0, drug: 0 };
    let manual = 0; let modality = 0;
    for (const line of visitLines) {
      const kind = physioItemKind(line);
      if (kind === 'drug') money.drug += line.amount; else money.procedure += line.amount;
      if (kind === 'manual') manual += 1;
      if (kind === 'modality') modality += 1;
      const entry = items.get(line.icode) ?? { icode: line.icode, name: line.itemName, kind, visits: 0, qty: 0, amount: 0, vns: new Set<string>() };
      entry.vns.add(visit.vn); entry.qty += line.qty; entry.amount += line.amount;
      items.set(line.icode, entry);
    }
    for (const [key, , words] of PHYSIO_EQUIPMENT) if (visitLines.some((line) => !line.isDrug && hasAny(line.itemName, words))) equipment.set(key, equipment.get(key)! + 1);
    manualLines += manual; modalityLines += modality;

    const isIpd = visit.an.trim() !== '';
    const isAfter = isTtmAfterHours({ serviceTime: visit.time }, rules);
    const right = ttmRightGroup(visit.pttype, visit.pttypeName, visit.hipdata, rules);
    addPeople(all, visit.hn, money);
    addPeople(groups.get(right)!, visit.hn, money);
    if (isIpd) { ipdVisits += 1; addPeople(ipd, visit.hn, money); }
    if (isAfter) { afterHoursVisits += 1; addPeople(after, visit.hn, money); }
    const keys: Record<PhysioPeriodType, string> = { day: visit.date, month: visit.date.slice(0, 7), fy: String(ttmFiscalYear(visit.date)) };
    for (const type of ['day', 'month', 'fy'] as const) {
      const bucket = periods[type].get(keys[type]) ?? { visits: 0, people: blankPeople() };
      bucket.visits += 1; addPeople(bucket.people, visit.hn, money);
      periods[type].set(keys[type], bucket);
    }
    const doctorName = visit.doctorName.trim() || 'ไม่ระบุ';
    const doctor = doctors.get(doctorName) ?? { visits: 0, hns: new Set<string>(), days: new Set<string>(), manual: 0, modality: 0 };
    doctor.visits += 1; doctor.hns.add(visit.hn); doctor.days.add(visit.date); doctor.manual += manual; doctor.modality += modality;
    doctors.set(doctorName, doctor);
    if (visit.pdxGroup.trim() !== '') {
      const entry = diagnoses.get(visit.pdxGroup) ?? { name: visit.pdxGroupName || visit.pdxName, hns: new Set<string>() };
      entry.hns.add(visit.hn);
      diagnoses.set(visit.pdxGroup, entry);
    }
    visitList.push({
      vn: visit.vn, hn: visit.hn, date: visit.date, time: visit.time, patientName: visit.patientName, pttype: visit.pttype, pttypeName: visit.pttypeName,
      right, rightName: TTM_RIGHT_GROUPS[right], ipd: isIpd, afterHours: isAfter, diagnosis: [visit.pdx, visit.pdxName].filter(Boolean).join(' '),
      doctorName, procedure: money.procedure, drug: money.drug, total: money.procedure + money.drug
    });
  }

  const staff = [...doctors.entries()].map(([name, row]): PhysioStaffRow => {
    const perDay = row.visits / row.days.size;
    const lineCount = row.manual + row.modality;
    return { name, visits: row.visits, days: row.days.size, perDay: round(perDay, 3), manualPerDay: round(lineCount ? perDay * row.manual / lineCount : perDay, 3), modalityPerDay: round(lineCount ? perDay * row.modality / lineCount : 0, 3) };
  }).sort((a, b) => b.visits - a.visits || byKey(a.name, b.name));
  const procedureLines = manualLines + modalityLines;
  const total = visits.length;
  const groupRows = GROUP_KEYS.map((key): PhysioGroupRow => ({ key, name: TTM_RIGHT_GROUPS[key], ...peopleRow(groups.get(key)!) }));
  const periodRows = (type: PhysioPeriodType): PhysioPeriodRow[] => [...periods[type].entries()].sort(([a], [b]) => byKey(a, b)).map(([key, bucket]) => ({ key, visits: bucket.visits, ...peopleRow(bucket.people) }));
  const appointments = data.appointments;

  return {
    visits: total, patients: hns.size, newPatients: hns.size - oldPatients, oldPatients, ipdVisits, opdVisits: total - ipdVisits, afterHoursVisits,
    change: data.previousVisits > 0 ? round((total - data.previousVisits) * 100 / data.previousVisits) : null,
    noShow: appointments && appointments.total > 0 ? { ...appointments, rate: round(appointments.missed * 100 / appointments.total) } : null,
    topDiagnoses: [...diagnoses.entries()].map(([code, row]) => ({ code, name: row.name, patients: row.hns.size })).sort((a, b) => b.patients - a.patients || byKey(a.code, b.code)).slice(0, 5),
    workload: {
      perPersonPerDay: staff.length ? round(staff.reduce((sum, row) => sum + row.perDay, 0) / staff.length, 2) : 0,
      manualShare: procedureLines ? round(manualLines * 100 / procedureLines, 0) : 0,
      modalityShare: procedureLines ? round(modalityLines * 100 / procedureLines, 0) : 0,
      staff
    },
    equipment: PHYSIO_EQUIPMENT.map(([key, name]) => {
      const count = equipment.get(key)!;
      const percent = total ? round(count * 100 / total, 0) : 0;
      return { key, name, visits: count, percent, level: percent >= 75 ? 'High' : percent >= 50 ? 'Mid' : 'Normal' };
    }),
    payers: groupRows.filter((row) => row.patients > 0).map((row) => ({ key: row.key, name: row.name, patients: row.patients, amount: row.total })).sort((a, b) => b.patients - a.patients || b.amount - a.amount),
    totals: { procedure: all.procedure, drug: all.drug, grand: all.procedure + all.drug },
    all: peopleRow(all), ipd: peopleRow(ipd), afterHours: peopleRow(after), groups: groupRows,
    periods: { day: periodRows('day'), month: periodRows('month'), fy: periodRows('fy') },
    doctors: staff.map((row) => ({ name: row.name, visits: row.visits, patients: doctors.get(row.name)!.hns.size })),
    items: [...items.values()].map(({ vns, ...row }) => ({ ...row, visits: vns.size })).sort((a, b) => b.visits - a.visits || b.amount - a.amount || byKey(a.icode, b.icode)),
    visitList
  };
}
