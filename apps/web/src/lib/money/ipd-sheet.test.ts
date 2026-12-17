// @vitest-environment node
import * as XLSX from '@e965/xlsx';
import { describe, expect, it } from 'vitest';
import { readIpdFile } from './ipd-sheet';

const workbook = (sheets: Record<string, unknown[][]>) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), name);
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
};
const file = (name: string, data: ArrayBuffer) => ({ name, arrayBuffer: async () => data });

describe('readIpdFile', () => {
  it('keeps the REP Detail only, blanks national IDs and trims empty cells at the end of rows', async () => {
    const data = workbook({ Detail: [['REP No.', 'TRAN_ID', 'PID', null], ['690900337', '826148417', '1111111111111', '']], Summary: [['skip']], 'Data Drug': [['x']] });
    expect(await readIpdFile(file('eclaim_11093_IP.xls', data))).toEqual({ name: 'eclaim_11093_IP.xls', sheets: { Detail: [['REP No.', 'TRAN_ID', 'PID'], ['690900337', '826148417']] } });
  });

  it('keeps รายงานพึงรับ and every รายละเอียด sheet of a Statement under their trimmed names', async () => {
    const data = workbook({ ' รายงานพึงรับ ': [['เลขที่เอกสาร 11093_IPUCS256810_01']], ' รายงานสรุป IP': [['งวด']], ' รายละเอียด(ข้อมูลปกติ) 1 IP': [['REP']], ' รายละเอียด(ข้อมูลอุทธรณ์) IP': [['REP']] });
    expect(Object.keys((await readIpdFile(file('STM.xls', data))).sheets)).toEqual(['รายงานพึงรับ', 'รายละเอียด(ข้อมูลปกติ) 1 IP', 'รายละเอียด(ข้อมูลอุทธรณ์) IP']);
  });

  it('says a workbook without those sheets is not an IP REP or Statement', async () => {
    expect(await readIpdFile(file('other.xlsx', workbook({ Sheet1: [['x']] })))).toEqual({ name: 'other.xlsx', sheets: {}, problem: 'ไฟล์นี้ไม่ใช่ REP หรือ Statement ผู้ป่วยใน' });
  });
});
