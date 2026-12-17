import { describe, expect, it } from 'vitest';
import { physioItemKind, summarizePhysio, type PhysioData, type PhysioItem, type PhysioVisit } from './physio-summary';

const rules = { rightMap: {}, afterHoursFrom: '16:00' };
const visit = (over: Partial<PhysioVisit>): PhysioVisit => ({
  vn: 'v1', hn: 'h1', date: '2026-12-01', time: '09:00:00', an: '', pttype: '89', pttypeName: 'บัตรทอง', hipdata: 'UCS', doctorName: 'นักกายภาพ ก',
  patientName: 'นายหนึ่ง', pdx: 'M545', pdxName: 'Low back pain', pdxGroup: 'M54', pdxGroupName: 'Dorsalgia', ...over
});
const item = (over: Partial<PhysioItem>): PhysioItem => ({ vn: 'v1', icode: 'x', income: '12', incomeName: 'ค่ากายภาพ', itemName: 'Exercise therapy', isDrug: false, qty: 1, amount: 100, ...over });
const data = (over: Partial<PhysioData>): PhysioData => ({ visits: [], items: [], returningHns: [], previousVisits: 0, appointments: null, ...over });

describe('physioItemKind', () => {
  it('sorts a charge line into ยา, ค่าบริการผู้ป่วยนอก, Modality or Manual Therapy', () => {
    expect(physioItemKind(item({ isDrug: true, itemName: 'Paracetamol' }))).toBe('drug');
    expect(physioItemKind(item({ itemName: 'ค่าบริการผู้ป่วยนอก ในเวลา' }))).toBe('opd_fee');
    expect(physioItemKind(item({ itemName: 'Ultrasound therapy' }))).toBe('modality');
    expect(physioItemKind(item({ itemName: 'ประคบร้อน (Hot pack)' }))).toBe('modality');
    expect(physioItemKind(item({ itemName: 'กระตุ้นไฟฟ้า TENS' }))).toBe('modality');
    expect(physioItemKind(item({ itemName: 'Joint mobilization' }))).toBe('manual');
    expect(physioItemKind(item({ itemName: 'Extension exercise' }))).toBe('manual');
    expect(physioItemKind(item({ itemName: 'Intensive stretching' }))).toBe('manual');
    expect(physioItemKind(item({ itemName: 'Shockwave therapy' }))).toBe('modality');
  });
});

describe('summarizePhysio', () => {
  it('counts visits and people, new and returning, OPD/IPD, after hours and the change from the previous range', () => {
    const s = summarizePhysio(data({
      visits: [visit({ vn: 'v1', hn: 'h1' }), visit({ vn: 'v2', hn: 'h1', date: '2026-12-02', time: '16:30:00' }), visit({ vn: 'v3', hn: 'h2', an: '690001' }), visit({ vn: 'v4', hn: 'h3' })],
      returningHns: ['h1'], previousVisits: 5
    }), rules);
    expect(s).toMatchObject({ visits: 4, patients: 3, newPatients: 2, oldPatients: 1, ipdVisits: 1, opdVisits: 3, afterHoursVisits: 1, change: -20 });
  });

  it('has no change when the previous range had no visits, and no no-show rate without appointments', () => {
    const s = summarizePhysio(data({ visits: [visit({})], appointments: { total: 0, missed: 0 } }), rules);
    expect(s.change).toBeNull();
    expect(s.noShow).toBeNull();
    expect(summarizePhysio(data({ visits: [visit({})], appointments: { total: 40, missed: 3 } }), rules).noShow).toEqual({ total: 40, missed: 3, rate: 7.5 });
  });

  it('ranks the top five ICD-10 groups by people', () => {
    const groups = ['M54', 'M54', 'I63', 'M17', 'M75', 'S93', 'G81', 'M54'];
    const s = summarizePhysio(data({ visits: groups.map((group, i) => visit({ vn: `v${i}`, hn: `h${i}`, pdxGroup: group, pdxGroupName: `name ${group}` })).concat(visit({ vn: 'vx', hn: 'hx', pdx: '', pdxGroup: '' })) }), rules);
    expect(s.topDiagnoses.map((row) => [row.code, row.patients])).toEqual([['M54', 3], ['G81', 1], ['I63', 1], ['M17', 1], ['M75', 1]]);
    expect(s.topDiagnoses[0]!.name).toBe('name M54');
  });

  it('works out the workload per therapist per working day with the Manual Therapy / Modality share', () => {
    const s = summarizePhysio(data({
      visits: [visit({ vn: 'a1', doctorName: 'ก' }), visit({ vn: 'a2', doctorName: 'ก', hn: 'h2' }), visit({ vn: 'a3', doctorName: 'ก', hn: 'h3', date: '2026-12-02' }), visit({ vn: 'b1', doctorName: 'ข', hn: 'h4' })],
      items: [item({ vn: 'a1', itemName: 'Ultrasound' }), item({ vn: 'a1', itemName: 'Mobilization' }), item({ vn: 'a2', itemName: 'Exercise' }), item({ vn: 'a3', itemName: 'Exercise' }), item({ vn: 'b1', itemName: 'Traction' })]
    }), rules);
    expect(s.workload.staff).toEqual([
      { name: 'ก', visits: 3, days: 2, perDay: 1.5, manualPerDay: 1.125, modalityPerDay: 0.375 },
      { name: 'ข', visits: 1, days: 1, perDay: 1, manualPerDay: 0, modalityPerDay: 1 }
    ]);
    expect(s.workload.perPersonPerDay).toBe(1.25);
    expect(s.workload.manualShare).toBe(60);
    expect(s.workload.modalityShare).toBe(40);
  });

  it('gives each gauge the share of visits that used the machine', () => {
    const s = summarizePhysio(data({
      visits: [visit({ vn: 'a' }), visit({ vn: 'b', hn: 'h2' }), visit({ vn: 'c', hn: 'h3' }), visit({ vn: 'd', hn: 'h4' })],
      items: [item({ vn: 'a', itemName: 'Ultrasound' }), item({ vn: 'b', itemName: 'อัลตร้าซาวด์' }), item({ vn: 'c', itemName: 'Ultrasound' }), item({ vn: 'a', itemName: 'Shock wave' }), item({ vn: 'a', itemName: 'Shock wave' }), item({ vn: 'b', itemName: 'Traction' }), item({ vn: 'c', itemName: 'Traction' })]
    }), rules);
    expect(s.equipment).toEqual([
      { key: 'ultrasound', name: 'Ultrasound', visits: 3, percent: 75, level: 'High' },
      { key: 'shockwave', name: 'Shockwave', visits: 1, percent: 25, level: 'Normal' },
      { key: 'traction', name: 'Traction', visits: 2, percent: 50, level: 'Mid' }
    ]);
  });

  it('adds money by สิทธิ group with the procedure and drug columns, and lists payers by people', () => {
    const s = summarizePhysio(data({
      visits: [visit({ vn: 'a' }), visit({ vn: 'b', hn: 'h2', pttype: '10', pttypeName: 'ข้าราชการ', hipdata: 'OFC', an: '6900', time: '17:00:00' })],
      items: [item({ vn: 'a', amount: 150 }), item({ vn: 'a', isDrug: true, itemName: 'Ibuprofen', amount: 30 }), item({ vn: 'b', amount: 200 }), item({ vn: 'zz', amount: 999 })]
    }), rules);
    expect(s.totals).toEqual({ procedure: 350, drug: 30, grand: 380 });
    expect(s.all).toEqual({ patients: 2, procedure: 350, drug: 30, total: 380 });
    expect(s.ipd).toEqual({ patients: 1, procedure: 200, drug: 0, total: 200 });
    expect(s.afterHours).toEqual(s.ipd);
    expect(s.groups.find((group) => group.key === 'uc')).toEqual({ key: 'uc', name: 'บัตรทอง (UC)', patients: 1, procedure: 150, drug: 30, total: 180 });
    expect(s.payers.map((payer) => [payer.key, payer.patients, payer.amount])).toEqual([['ofc', 1, 200], ['uc', 1, 180]]);
    expect(s.visitList[0]).toMatchObject({ vn: 'a', rightName: 'บัตรทอง (UC)', diagnosis: 'M545 Low back pain', procedure: 150, drug: 30, total: 180, ipd: false, afterHours: false });
  });

  it('buckets visits by day, month and ปีงบ and tallies therapists and items', () => {
    const s = summarizePhysio(data({
      visits: [visit({ vn: 'a', date: '2026-09-30' }), visit({ vn: 'b', hn: 'h2', date: '2026-10-01' }), visit({ vn: 'c', date: '2026-10-02', doctorName: '' })],
      items: [item({ vn: 'a', amount: 100 }), item({ vn: 'b', amount: 50, qty: 2 }), item({ vn: 'c', amount: 70 })]
    }), rules);
    expect(s.periods.fy).toEqual([{ key: '2569', visits: 1, patients: 1, procedure: 100, drug: 0, total: 100 }, { key: '2570', visits: 2, patients: 2, procedure: 120, drug: 0, total: 120 }]);
    expect(s.periods.month.map((row) => row.key)).toEqual(['2026-09', '2026-10']);
    expect(s.periods.day).toHaveLength(3);
    expect(s.doctors).toEqual([{ name: 'นักกายภาพ ก', visits: 2, patients: 2 }, { name: 'ไม่ระบุ', visits: 1, patients: 1 }]);
    expect(s.items).toEqual([{ icode: 'x', name: 'Exercise therapy', kind: 'manual', visits: 3, qty: 4, amount: 220 }]);
  });
});
