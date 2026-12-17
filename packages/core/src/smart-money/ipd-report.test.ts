import { describe, expect, it } from 'vitest';
import type { NhsoCell } from '@backoffice/contracts';
import { ipdFileKind, parseIpdRep, parseIpdStm } from './ipd-report';

const at = (cells: Record<number, NhsoCell>, n = 120): NhsoCell[] => { const row: NhsoCell[] = Array.from({ length: n }, () => null); for (const [k, v] of Object.entries(cells)) row[Number(k)] = v; return row; };

// Shaped like eclaim_11093_IP_….xls (sheet Detail); names and IDs are made up.
const detail = [
  at({ 0: 'ออกรายงานวันที่ 26/11/2569 เวลา 17:18', 6: 'รายงานการรักษาผู้ป่วยของหน่วยบริการ' }),
  at({ 15: 'เลขที่เอกสาร eclaim_11093_IP_25690930_164533543' }),
  at({ 0: 'REP No.', 1: 'ลำดับที่', 2: 'TRAN_ID', 3: 'HN', 4: 'AN', 5: 'PID', 6: 'ชื่อ-สกุล', 8: 'วันเข้ารักษา', 9: 'วันจำหน่าย', 10: 'ชดเชยสุทธิ', 13: 'Error Code', 15: 'กองทุนย่อย', 21: 'สิทธิหลัก', 35: 'DRG', 36: 'RW', 38: 'เรียกเก็บ\n(1)', 43: 'อัตราจ่าย/Point\n(4)', 48: 'AdjRW2\n(8 = 6x7)', 114: ' Remark', 117: 'SEQ NO' }),
  at({ 75: 'CATARACT' }),
  at({ 10: 'สปสช.', 38: 'กลุ่มที่ไม่ใช่กลุ่มค่ารถ', 40: 'รวมยอดเรียกเก็บ\n(1.3) = (1.1)+(1.2)' }),
  at({ 0: '690900337', 1: 1, 2: '826148417', 3: '000000001', 4: '690002494', 5: null, 6: 'นาย ทดสอบ หนึ่ง', 8: '02/09/2026 15:35:00', 9: '07/09/2026 10:30:00', 10: 1812.87, 13: '-', 15: 'IPINRGR', 21: 'WEL', 35: '03521', 38: 8394.5, 40: 10123, 43: 3069.02, 48: '0.5907', 117: '-' }),
  at({ 0: '690900337', 1: 2, 2: '826148418', 3: '000000002', 4: '690002495', 8: '01/09/2026 08:00:00', 9: '03/09/2026 09:00:00', 10: '4,481.68', 13: '-', 15: 'IPINRGR', 21: 'WEL', 35: '20512', 40: '230.00', 43: 5100, 48: '2.1968', 114: 'HOMEWARD' }),
  at({ 0: '690900337', 1: 3, 2: '826148419', 4: '690002496', 8: '01/09/2026 08:00:00', 9: '04/09/2026 09:00:00', 10: 0, 13: 'C438', 40: 500, 43: 9600, 48: '0.3' }),
  at({ 40: 'DM06=มะเร็งเม็ดเลือดขาว (DMLP54) ' })
];

const stmHead = (title: string) => [
  at({ 0: 'ออกรายงานวันที่ 26/11/2569 เวลา 17:06' }, 42),
  at({ 0: 'เลขที่เอกสาร 11093_IPUCS256810_01' }, 42),
  at({ 0: title }, 42),
  at({ 0: 'REP', 1: 'ลำดับที่', 2: 'TRAN_ID', 3: 'HN', 4: 'AN', 5: 'PID', 6: 'ชื่อ - สกุล', 7: 'วันเข้ารักษา', 8: 'วันจำหน่าย', 9: 'MAININSCL', 10: 'PROJCODE', 11: 'เรียกเก็บ', 12: 'กองทุน IP', 21: 'พึงรับ', 37: 'ยอดชดเชยทั้งสิ้น', 41: 'SEQ NO' }, 42),
  at({ 12: 'พรบ.', 13: 'AdjRW', 14: 'ล่าช้า (PS)', 16: 'CCUF', 17: 'AdjRW2', 18: 'อัตราจ่าย', 19: 'เงินเดือน', 20: 'จ่ายชดเชยหลังหัก พรบ.และเงินเดือน', 21: 'OP', 22: 'IP' }, 42),
  at({ 12: '(2)', 22: 'ยอดชดเชยที่คำนวณได้', 23: 'ยอดชดเชยที่จ่ายจริง' }, 42)
];
const stmRow = (rep: string, an: string, discharge: string, claim: string, adj: string, rate: string, paid: string, total: number) =>
  at({ 0: rep, 1: '1', 2: '697864956', 3: '000000001', 4: an, 6: 'นาย ทดสอบ', 7: '11/09/2025 17:30:00', 8: discharge, 9: 'UCS', 11: claim, 12: '0.00', 13: adj, 17: `               ${adj}`, 18: rate, 19: '0.00', 20: paid, 22: paid, 23: paid, 37: total, 40: 'FDH' }, 42);
const stm = {
  'รายงานพึงรับ': [
    at({ 0: 'เลขที่เอกสาร 11093_IPUCS256810_01' }, 8),
    at({ 0: 'ข้อมูลปกติ' }, 8),
    at({ 0: 'ประเภท', 1: 'จำนวน REP ที่ส่ง', 2: 'จำนวนราย (ผ่าน A)', 3: 'ผลรวม ADJRW', 4: 'จ่ายชดเชย', 5: 'ยอดหักเงินเดือน สป.', 6: 'ยอดหักเงินเดือน adjrw paid*380' }, 8),
    at({ 0: 'ผู้ป่วยใน', 1: '11', 2: '391', 3: '253.2353', 4: 2152715.02, 5: 712841, 6: 0 }, 8),
    at({ 5: 'รวม', 6: 1439874.02 }, 8),
    at({ 0: 'ข้อมูลอุทธรณ์' }, 8),
    at({ 0: 'ประเภท', 1: 'จำนวน REP ที่ส่ง', 2: 'จำนวนราย (ผ่าน A)', 3: 'ผลรวม ADJRW', 4: 'จ่ายชดเชย', 5: 'ยอดหักเงินเดือน สป.', 6: 'ยอดหักเงินเดือน adjrw paid*380' }, 8),
    at({ 5: 'รวม', 6: 0 }, 8)
  ],
  'รายงานสรุป IP': [at({ 0: 'งวด' }, 26)],
  'รายละเอียด(ข้อมูลปกติ) 1 IP': [...stmHead('ข้อมูลปกติ'), stmRow('681000009', '680003157', '22/09/2025 11:00:00', '19079.5', '.9877', '8,350.00', '8,247.30', 8247.3), at({ 36: 'รวม', 37: 8247.3 }, 42), at({ 0: 'REP', 1: 'เลขที่เอกสารตอบกลับ' }, 42)],
  'รายละเอียด(ข้อมูลปกติ) 2 IP': [...stmHead('ข้อมูลปกติ'), stmRow('681000135', '680003736', '22/10/2025 20:52:00', '1331.75', '.3341', '9,600.00', '2,789.74', 3062.74)],
  'รายละเอียด(ข้อมูลอุทธรณ์) IP': [...stmHead('ข้อมูลอุทธรณ์'), at({ 36: 'รวม', 37: 0 }, 42)]
};

describe('ipdFileKind', () => {
  it('tells an IP REP from an IPUCS Statement by its sheets', () => {
    expect(ipdFileKind({ Detail: detail })).toBe('rep');
    expect(ipdFileKind(stm)).toBe('stm');
    expect(ipdFileKind({ ' รายงานพึงรับ ': stm['รายงานพึงรับ'], ' รายละเอียด(ข้อมูลปกติ) 1 IP': stm['รายละเอียด(ข้อมูลปกติ) 1 IP'] })).toBe('stm');
    expect(ipdFileKind({ 'พึงรับ': [] })).toBeNull();
    expect(ipdFileKind({ Detail: [at({ 0: 'REP', 2: 'TRAN_ID' })] })).toBeNull();
  });
});

describe('parseIpdRep', () => {
  it('reads one line per admission with the columns found by their labels', () => {
    const parsed = parseIpdRep({ Detail: detail });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.lines).toHaveLength(3);
    expect(parsed.lines[0]).toEqual({ repNo: '690900337', tranId: '826148417', an: '690002494', admitDate: '2026-09-02', dischargeDate: '2026-09-07', drg: '03521', adjrw2: 0.5907, rate: 3069.02, claim: 10123, net: 1812.87, error: '', fund: 'IPINRGR', inscl: 'WEL', remark: '' });
    expect(parsed.lines[1]).toMatchObject({ claim: 230, net: 4481.68, remark: 'HOMEWARD', rate: 5100, adjrw2: 2.1968 });
    expect(parsed.lines[2]).toMatchObject({ error: 'C438', net: 0, fund: '', drg: '' });
  });

  it('refuses a sheet without the IP header', () => {
    expect(parseIpdRep({ Detail: [at({ 0: 'REP', 2: 'TRAN_ID' })] })).toEqual({ ok: false, message: expect.stringContaining('REP') });
  });
});

describe('parseIpdStm', () => {
  it('reads the document totals and every admission of every รายละเอียด sheet', () => {
    const parsed = parseIpdStm(stm);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.doc).toEqual({ docNo: '11093_IPUCS256810_01', cases: 391, adjrw2: 253.2353, paid: 2152715.02, salaryDeduct: 712841 });
    expect(parsed.lines).toEqual([
      { docNo: '11093_IPUCS256810_01', kind: 'normal', repNo: '681000009', tranId: '697864956', an: '680003157', admitDate: '2025-09-11', dischargeDate: '2025-09-22', inscl: 'UCS', claim: 19079.5, adjrw2: 0.9877, rate: 8350, salary: 0, paid: 8247.3, total: 8247.3 },
      expect.objectContaining({ repNo: '681000135', an: '680003736', rate: 9600, adjrw2: 0.3341, total: 3062.74, dischargeDate: '2025-10-22' })
    ]);
  });

  it('marks rows of the อุทธรณ์ sheet as appeal', () => {
    const appeal = { ...stm, 'รายละเอียด(ข้อมูลอุทธรณ์) IP': [...stmHead('ข้อมูลอุทธรณ์'), stmRow('681000200', '680009999', '01/10/2025 10:00:00', '100', '.1', '8,350.00', '835.00', 835)] };
    const parsed = parseIpdStm(appeal);
    expect(parsed.ok && parsed.lines.find((line) => line.an === '680009999')?.kind).toBe('appeal');
  });

  it('refuses a workbook without เลขที่เอกสาร', () => {
    expect(parseIpdStm({ 'รายงานพึงรับ': [], 'รายละเอียด(ข้อมูลปกติ) 1 IP': [] })).toEqual({ ok: false, message: expect.stringContaining('Statement') });
  });
});
