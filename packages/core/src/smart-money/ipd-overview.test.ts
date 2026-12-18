import { describe, expect, it } from 'vitest';
import { IPD_HOME_PROVINCE, ipdOverview, type IpdHosxpAdmission } from './ipd-overview';
import type { IpdAdmission } from './ipd-summary';

const adm = (over: Partial<IpdAdmission>): IpdAdmission => ({
  an: '1', hn: '', name: '', admitDate: '2026-09-01', dischargeDate: '2026-09-05', drg: '', adjrw2: 1, claim: 1000, repNet: 500, stmTotal: null,
  status: 'waiting', group: 'inside', errors: [], repNos: ['690900337'], periods: [], ...over
});
const hos = (over: Partial<IpdHosxpAdmission>): IpdHosxpAdmission => ({ an: '1', hn: '000000001', name: 'นาย ทดสอบ', dischargeDate: '2026-09-05', province: IPD_HOME_PROVINCE, ...over });

describe('ipdOverview', () => {
  const admissions = [
    adm({ an: 'P1', status: 'paid', stmTotal: 900, claim: 1000, adjrw2: 1.2, dischargeDate: '2026-09-05' }),
    adm({ an: 'E1', status: 'error', errors: ['C438'], claim: 400, adjrw2: 0.4, group: 'outside', dischargeDate: '2026-08-20' }),
    adm({ an: 'W1', status: 'waiting', claim: 300, adjrw2: 0.3, group: 'homeward', dischargeDate: '2026-08-01' }),
    adm({ an: 'S1', status: 'paid', stmTotal: 200, claim: 250, adjrw2: 0.2, repNos: [], repNet: null, group: 'outside', dischargeDate: '2026-09-02' })
  ];
  const hosxp = [
    hos({ an: 'P1', hn: '000000011' }),
    hos({ an: 'E1' }),
    hos({ an: 'W1' }),
    hos({ an: 'U1', hn: '000000099', name: 'นาง ยังไม่ส่ง', dischargeDate: '2026-09-10', province: IPD_HOME_PROVINCE }),
    hos({ an: 'U2', dischargeDate: '2026-08-15', province: '40' }),
    hos({ an: 'U3', dischargeDate: '2026-08-16', province: '' })
  ];
  const o = ipdOverview(admissions, hosxp, 'ok');

  it('puts every AN of HOSxP, REP and Statement in one list with where it was found and its status', () => {
    expect(o.rows.map((row) => [row.an, row.status, row.inHosxp, row.inRep, row.inStm])).toEqual([
      ['U1', 'unsent', true, false, false],
      ['P1', 'paid', true, true, true],
      ['S1', 'paid', false, false, true],
      ['E1', 'error', true, true, false],
      ['U3', 'unsent', true, false, false],
      ['U2', 'unsent', true, false, false],
      ['W1', 'waiting', true, true, false]
    ]);
    expect(o.rows.find((row) => row.an === 'U1')).toMatchObject({ hn: '000000099', name: 'นาง ยังไม่ส่ง', claim: 0, adjrw2: 0, stmTotal: null, errors: [] });
    expect(o.rows.find((row) => row.an === 'P1')).toMatchObject({ hn: '000000011', stmTotal: 900 });
  });

  it('groups an AN not yet sent by จังหวัดตามที่อยู่: the hospital province is ในจังหวัด, any other or none ต่างจังหวัด', () => {
    expect(o.rows.find((row) => row.an === 'U1')?.group).toBe('inside');
    expect(o.rows.find((row) => row.an === 'U2')?.group).toBe('outside');
    expect(o.rows.find((row) => row.an === 'U3')?.group).toBe('outside');
  });

  it('counts each group and the total against the HOSxP base', () => {
    expect(o.groups.inside).toEqual({ base: 2, hosxp: 2, rep: 1, stm: 1, error: 0, waiting: 0, unsent: 1, adjrw2: 1.2, claim: 1000, paid: 900 });
    expect(o.groups.outside).toEqual({ base: 3, hosxp: 3, rep: 1, stm: 1, error: 1, waiting: 0, unsent: 2, adjrw2: 0.6, claim: 650, paid: 200 });
    expect(o.groups.homeward).toEqual({ base: 1, hosxp: 1, rep: 1, stm: 0, error: 0, waiting: 1, unsent: 0, adjrw2: 0.3, claim: 300, paid: 0 });
    expect(o.total).toEqual({ base: 6, hosxp: 6, rep: 3, stm: 2, error: 1, waiting: 1, unsent: 3, adjrw2: 2.1, claim: 1950, paid: 1100 });
  });

  it('adds up AN (HOSxP) and รายรับ STM by month of วันจำหน่าย per group, oldest first', () => {
    expect(o.months).toEqual([
      { month: '2026-08', groups: { inside: { hosxp: 0, paid: 0 }, outside: { hosxp: 3, paid: 0 }, homeward: { hosxp: 1, paid: 0 } } },
      { month: '2026-09', groups: { inside: { hosxp: 2, paid: 900 }, outside: { hosxp: 0, paid: 200 }, homeward: { hosxp: 0, paid: 0 } } }
    ]);
  });

  it('falls back to every AN as the base when HOSxP could not be read', () => {
    const off = ipdOverview(admissions, [], 'failed');
    expect(off.hosxp).toBe('failed');
    expect(off.rows.every((row) => !row.inHosxp)).toBe(true);
    expect(off.total).toMatchObject({ base: 4, hosxp: 0, unsent: 0, rep: 3, stm: 2 });
    expect(off.months.map((m) => m.groups.outside.hosxp)).toEqual([1, 1]);
  });

  it('has nothing to show for an empty range', () => {
    expect(ipdOverview([], [], 'ok')).toMatchObject({ rows: [], months: [], total: { base: 0, hosxp: 0, paid: 0 } });
  });
});
