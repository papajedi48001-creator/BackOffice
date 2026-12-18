import { describe, expect, it } from 'vitest';
import type { IpdRepLine, IpdStmDoc, IpdStmLine } from './ipd-report';
import { ipdGroup, ipdPeriod, summarizeIpd } from './ipd-summary';

const rep = (over: Partial<IpdRepLine>): IpdRepLine => ({ repNo: '690900337', tranId: '1', an: '1', admitDate: '2026-09-01', dischargeDate: '2026-09-05', drg: '03521', adjrw2: 0.5, rate: 5100, claim: 1000, net: 500, error: '', fund: 'IPINRGR', inscl: 'WEL', remark: '', ...over });
const stm = (over: Partial<IpdStmLine>): IpdStmLine => ({ docNo: '11093_IPUCS256810_01', kind: 'normal', repNo: '681000009', tranId: '9', an: '1', admitDate: '2026-09-01', dischargeDate: '2026-09-05', inscl: 'UCS', claim: 1000, adjrw2: 0.5, rate: 8350, salary: 0, paid: 400, total: 400, ...over });
const doc: IpdStmDoc = { docNo: '11093_IPUCS256810_01', cases: 3, adjrw2: 1.5, paid: 1200, salaryDeduct: 300 };

describe('ipdGroup', () => {
  it('puts HOMEWARD first, then อัตราจ่าย 9,600 or more as ต่างจังหวัด, the rest ในจังหวัด', () => {
    expect(ipdGroup('HOMEWARD', 9600)).toBe('homeward');
    expect(ipdGroup('homeward ', 5100)).toBe('homeward');
    expect(ipdGroup('', 9600)).toBe('outside');
    expect(ipdGroup('', 10000)).toBe('outside');
    expect(ipdGroup('', 5100)).toBe('inside');
    expect(ipdGroup('', 3069.02)).toBe('inside');
  });
  it('shows the Statement period without the hcode', () => {
    expect(ipdPeriod('11093_IPUCS256810_01')).toBe('IPUCS256810_01');
  });
});

describe('summarizeIpd', () => {
  const reps = [
    rep({ an: 'A1', claim: 1000, net: 500, rate: 5100, adjrw2: 0.5 }),
    rep({ an: 'A2', claim: 230, net: 4000, rate: 3069.02, remark: 'HOMEWARD', adjrw2: 2 }),
    rep({ an: 'A3', claim: 300, net: 0, rate: 9600, error: 'C438', adjrw2: 0.3, dischargeDate: '2026-09-09' }),
    rep({ an: 'A4', claim: 100, net: 90, rate: 10000, adjrw2: 0.1, dischargeDate: '2026-09-01' })
  ];
  const stms = [
    stm({ an: 'A1', repNo: '681000009', claim: 1000, total: 450, rate: 8350, adjrw2: 0.5 }),
    stm({ an: 'B1', repNo: '681000011', claim: 2000, total: 900, rate: 9600, adjrw2: 1, dischargeDate: '2026-09-07' }),
    stm({ an: 'A1', kind: 'appeal', repNo: '681000009', claim: 0, total: 50, rate: 8350, adjrw2: 0 })
  ];
  const people = new Map([['A1', { hn: '000000001', name: 'นาย ทดสอบ' }]]);
  const s = summarizeIpd(reps, stms, [doc], people);

  it('adds up the REP by กลุ่มกองทุน', () => {
    expect(s.rep).toMatchObject({ cases: 4, passed: 3, claim: 1630, net: 4590, adjrw2: 2.9 });
    expect(s.rep.groups.inside).toEqual({ cases: 1, claim: 1000, adjrw2: 0.5, net: 500, rates: [5100] });
    expect(s.rep.groups.homeward).toEqual({ cases: 1, claim: 230, adjrw2: 2, net: 4000, rates: [3069.02] });
    expect(s.rep.groups.outside).toEqual({ cases: 2, claim: 400, adjrw2: 0.4, net: 90, rates: [9600, 10000] });
  });

  it('adds up the Statement by อัตราจ่าย and by REP, with the salary deduction of its documents', () => {
    expect(s.stm).toMatchObject({ cases: 3, claim: 3000, adjrw2: 1.5, total: 1400, salaryDeduct: 300, net: 1100 });
    expect(s.stm.byRate.inside).toEqual({ cases: 2, claim: 1000, adjrw2: 0.5, total: 500, rates: [8350] });
    expect(s.stm.byRate.outside).toEqual({ cases: 1, claim: 2000, adjrw2: 1, total: 900, rates: [9600] });
    expect(s.stm.byRep).toEqual([
      { repNo: '681000009', period: 'IPUCS256810_01', cases: 2, claim: 1000, total: 500 },
      { repNo: '681000011', period: 'IPUCS256810_01', cases: 1, claim: 2000, total: 900 }
    ]);
    expect(s.stm.docs).toEqual([{ docNo: '11093_IPUCS256810_01', period: 'IPUCS256810_01', salaryDeduct: 300, applied: 300, partial: false }]);
  });

  it('takes a share of หักเงินเดือน, by ยอดชดเชย, when the range holds only part of a Statement', () => {
    const half = summarizeIpd([], [stm({ an: 'C1', total: 300 })], [{ docNo: '11093_IPUCS256810_01', cases: 2, adjrw2: 1, paid: 1200, salaryDeduct: 400 }], new Map());
    expect(half.stm).toMatchObject({ total: 300, salaryDeduct: 100, net: 200 });
    expect(half.stm.docs).toEqual([{ docNo: '11093_IPUCS256810_01', period: 'IPUCS256810_01', salaryDeduct: 400, applied: 100, partial: true }]);
  });

  it('gives one row per AN, newest discharge first, with its status', () => {
    expect(s.admissions.map((row) => [row.an, row.status, row.repNet, row.stmTotal, row.name])).toEqual([
      ['A3', 'error', 0, null, ''],
      ['B1', 'paid', null, 900, ''],
      ['A1', 'paid', 500, 500, 'นาย ทดสอบ'],
      ['A2', 'waiting', 4000, null, ''],
      ['A4', 'waiting', 90, null, '']
    ]);
    expect(s.admissions.find((row) => row.an === 'A1')).toMatchObject({ hn: '000000001', group: 'inside', repNos: ['690900337'], periods: ['IPUCS256810_01'], claim: 1000 });
    expect(s.admissions.find((row) => row.an === 'B1')).toMatchObject({ group: 'outside', claim: 2000, adjrw2: 1, drg: '' });
    expect(s.admissions.find((row) => row.an === 'A3')?.errors).toEqual(['C438']);
  });

  it('counts an admission sent again in a later REP once, by its newest REP', () => {
    const again = summarizeIpd([rep({ an: 'R1', repNo: '690900099', error: 'C438', net: 0 }), rep({ an: 'R1', repNo: '690900337', net: 700 }), rep({ an: 'R2', repNo: '99', net: 10 })], [], [], new Map());
    expect(again.rep).toMatchObject({ cases: 2, passed: 2, net: 710 });
    expect(again.admissions.find((row) => row.an === 'R1')).toMatchObject({ status: 'waiting', repNet: 700, repNos: ['690900337'] });
  });

  it('keeps REP rows without an AN apart', () => {
    const blank = summarizeIpd([rep({ an: '', tranId: '1' }), rep({ an: '', tranId: '2' })], [], [], new Map());
    expect(blank.rep.cases).toBe(2);
    expect(blank.admissions).toHaveLength(2);
  });

  it('gives the people and the money once per admission: paid from the Statement, else the REP', () => {
    expect(s.people).toBe(5);
    expect(s.compensation).toBe(500 + 900 + 4000 + 0 + 90);
  });

  it('is empty without rows', () => {
    const empty = summarizeIpd([], [], [], new Map());
    expect(empty.admissions).toEqual([]);
    expect(empty.stm.net).toBe(0);
  });
});
