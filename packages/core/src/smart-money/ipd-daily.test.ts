import { describe, expect, it } from 'vitest';
import { IPD_HOME_PROVINCE } from './ipd-overview';
import { ipdDaily, ipdIsHomeWard, ipdSummaryDone, type IpdDailyInput, type IpdDailyPatient } from './ipd-daily';

const p = (over: Partial<IpdDailyPatient>): IpdDailyPatient => ({ an: '1', ward: '01', province: IPD_HOME_PROVINCE, regdate: '2026-12-20', dchdate: '', dchtype: '1', summary: '', ...over });

describe('ipdIsHomeWard / ipdSummaryDone', () => {
  it('knows a Home ward by its name', () => {
    expect(ipdIsHomeWard('Home ward')).toBe(true);
    expect(ipdIsHomeWard('HomeWard วาริชภูมิ')).toBe(true);
    expect(ipdIsHomeWard('หอผู้ป่วยโฮมวอร์ด')).toBe(true);
    expect(ipdIsHomeWard('หอผู้ป่วยในชาย')).toBe(false);
  });
  it('counts a chart as summarized by the doctor from ipt_summary_status 2 (รอเวชระเบียนลงรหัส) on, never at 1 (รอแพทย์สรุป) or blank', () => {
    expect(['2', '3', '4', '99'].map(ipdSummaryDone)).toEqual([true, true, true, true]);
    expect(['1', '', '0'].map(ipdSummaryDone)).toEqual([false, false, false]);
  });
});

describe('ipdDaily', () => {
  const input: IpdDailyInput = {
    wards: [
      { ward: '01', name: 'หอผู้ป่วยในชาย', beds: 30, active: true },
      { ward: '02', name: 'หอผู้ป่วยในหญิง', beds: 30, active: true },
      { ward: '09', name: 'Home ward', beds: 20, active: true },
      { ward: '99', name: 'ปิดแล้ว', beds: 10, active: false }
    ],
    patients: [
      p({ an: 'A1', regdate: '2026-12-23' }),
      p({ an: 'A2', regdate: '2026-12-23', province: '40', ward: '02' }),
      p({ an: 'A3', regdate: '2026-12-23', ward: '09' }),
      p({ an: 'S1' }), p({ an: 'S2', ward: '02' }),
      p({ an: 'D1', dchdate: '2026-12-23', summary: '2' }),
      p({ an: 'D2', dchdate: '2026-12-23', dchtype: '4', summary: '1' }),
      p({ an: 'D3', dchdate: '2026-12-23', ward: '09', summary: '2' }),
      p({ an: 'O1', dchdate: '2026-12-01', summary: '1', ward: '02' }),
      p({ an: 'O2', dchdate: '2026-12-15', summary: '1', ward: '02' }),
      p({ an: 'O3', dchdate: '2026-12-02', summary: '4', ward: '02' })
    ]
  };
  const d = ipdDaily(input, '2026-12-23');

  it('counts today’s admissions by ในจังหวัด, ต่างจังหวัด and Home ward', () => {
    expect(d.admit).toEqual({ total: 3, inside: 1, outside: 1, homeward: 1 });
  });

  it('counts today’s discharges as กลับบ้าน, Refer (dchtype 4) and Home ward', () => {
    expect(d.discharge).toEqual({ total: 3, normal: 1, refer: 1, homeward: 1 });
  });

  it('counts patients still in and the beds of active wards other than Home ward', () => {
    expect(d.active).toEqual({ total: 5, inBeds: 4, beds: 60, free: 56 });
  });

  it('measures chart summaries of today and the ones overdue past 14 days', () => {
    expect(d.chart).toEqual({ total: 3, done: 2, pending: 1, overdue: 1 });
  });

  it('lists the charts of the range by ward with pending and overdue', () => {
    expect(d.wards).toEqual([
      { ward: '01', name: 'หอผู้ป่วยในชาย', total: 2, done: 1, pending: 1, overdue: 0 },
      { ward: '02', name: 'หอผู้ป่วยในหญิง', total: 3, done: 1, pending: 1, overdue: 1 },
      { ward: '09', name: 'Home ward', total: 1, done: 1, pending: 0, overdue: 0 }
    ]);
  });
});
