import { describe, expect, it } from 'vitest';
import { permissionModules } from './access.ts';
import { grantableRoleSchema, testerModuleCodes } from './admin.ts';
import { dentalGroupSchema, dentalPeriodSchema, MONEY_MODULE, moneyMemberInputSchema, moneyPageSchema, nhsoUploadSchema, fdhUploadSchema, fdhKindSchema, fdhRemoveSchema, dpUploadSchema, dpRemoveSchema, imcUploadSchema, ofcUploadSchema, ipdUploadSchema } from './smart-money.ts';

const uuid = '0b6f3c1e-5d1a-4c8e-9a51-2f7c1d9e8b10';

describe('smart-money module wiring', () => {
  it('maps money.manage to the module and adds the manager and tester roles', () => {
    expect(MONEY_MODULE).toBe('smart-money');
    expect(permissionModules['money.manage']).toBe('smart-money');
    expect(grantableRoleSchema.safeParse('money-manager').success).toBe(true);
    expect(grantableRoleSchema.safeParse('smart-money-tester').success).toBe(true);
    expect(testerModuleCodes).toContain('smart-money');
  });
});

describe('moneyMemberInputSchema', () => {
  it('accepts a person with at least one page', () => {
    expect(moneyMemberInputSchema.safeParse({ personId: uuid, pages: ['dental'] }).success).toBe(true);
  });
  it('rejects a member with no page', () => {
    expect(moneyMemberInputSchema.safeParse({ personId: uuid, pages: [] }).success).toBe(false);
  });
  it('rejects an unknown page', () => {
    expect(moneyMemberInputSchema.safeParse({ personId: uuid, pages: ['x'] }).success).toBe(false);
  });
  it('rejects an extra key', () => {
    expect(moneyMemberInputSchema.safeParse({ personId: uuid, pages: ['dental'], role: 'HEAD' }).success).toBe(false);
  });
});

describe('dental filter enums', () => {
  it('lists the pages, groups and periods', () => {
    expect(moneyPageSchema.options).toEqual(['dental', 'nhso', 'fdh', 'disability', 'ttm', 'herb', 'ofc', 'ipd', 'physio']);
    expect(dentalGroupSchema.options).toEqual(['pttype', 'paccount']);
    expect(dentalPeriodSchema.options).toEqual(['day', 'month']);
  });
});

describe('nhsoUploadSchema', () => {
  const table = [['หน่วยบริการ 11093 โรงพยาบาลวาริชภูมิ'], ['ลำดับ', 'วันที่โอน', 1.5, true, null]];
  it('accepts a file name and a table of strings, numbers, booleans and blanks', () => {
    expect(nhsoUploadSchema.safeParse({ fileName: 'nhso 11093 2569.xlsx', aoa: table }).success).toBe(true);
  });
  it('rejects 81 columns, a 1,001-character cell, 20,001 rows, an object cell and an extra key', () => {
    expect(nhsoUploadSchema.safeParse({ fileName: 'a.xlsx', aoa: [Array(81).fill('x')] }).success).toBe(false);
    expect(nhsoUploadSchema.safeParse({ fileName: 'a.xlsx', aoa: [['x'.repeat(1001)]] }).success).toBe(false);
    expect(nhsoUploadSchema.safeParse({ fileName: 'a.xlsx', aoa: Array(20001).fill([1]) }).success).toBe(false);
    expect(nhsoUploadSchema.safeParse({ fileName: 'a.xlsx', aoa: [[{}]] }).success).toBe(false);
    expect(nhsoUploadSchema.safeParse({ fileName: 'a.xlsx', aoa: table, hcode: '11093' }).success).toBe(false);
  });
  it('rejects an empty or long file name', () => {
    expect(nhsoUploadSchema.safeParse({ fileName: '', aoa: table }).success).toBe(false);
    expect(nhsoUploadSchema.safeParse({ fileName: 'a'.repeat(256), aoa: table }).success).toBe(false);
  });
});

describe('fdhUploadSchema', () => {
  const sheets = { Detail: [['REP No.', 'TRAN_ID'], ['691100011', 835483474, null, true]], 'Data DENY': [] };
  it('accepts a file name and up to 6 named sheets of rows', () => {
    expect(fdhUploadSchema.safeParse({ fileName: 'eclaim_11093_OP_1.xls', sheets }).success).toBe(true);
    expect(fdhKindSchema.options).toEqual(['rep', 'stm']);
  });
  it('rejects 7 sheets, 201 cells, 30,001 rows, a long sheet name and an extra key', () => {
    const seven = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [`s${index}`, []]));
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets: seven }).success).toBe(false);
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets: { Detail: [Array(201).fill('x')] } }).success).toBe(false);
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets: { Detail: [Array(120).fill('x')] } }).success).toBe(true);
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets: { Detail: Array(30001).fill([1]) } }).success).toBe(false);
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets: { ['x'.repeat(101)]: [] } }).success).toBe(false);
    expect(fdhUploadSchema.safeParse({ fileName: 'a.xls', sheets, kind: 'rep' }).success).toBe(false);
  });
});

describe('fdhRemoveSchema', () => {
  it('takes a kind and an optional เลขที่เอกสาร of letters, digits and _ only', () => {
    expect(fdhRemoveSchema.safeParse({ kind: 'rep', docNo: 'eclaim_11093_OP_1' }).success).toBe(true);
    expect(fdhRemoveSchema.safeParse({ kind: 'stm' }).success).toBe(true);
    expect(fdhRemoveSchema.safeParse({ kind: 'rep', docNo: '../x' }).success).toBe(false);
    expect(fdhRemoveSchema.safeParse({ kind: 'rep', docNo: 'a'.repeat(101) }).success).toBe(false);
    expect(fdhRemoveSchema.safeParse({ kind: 'all' }).success).toBe(false);
    expect(fdhRemoveSchema.safeParse({ kind: 'rep', extra: 1 }).success).toBe(false);
  });
});

describe('dpUploadSchema', () => {
  const uploadId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const rows = [['เลขที่อ้างอิง', 'ชื่อบริการฟื้นฟู'], ['R1', 'กายภาพบำบัด', 1.5, true, null]];
  it('accepts a file name, an upload id and up to 1,501 rows of 80 cells', () => {
    expect(dpUploadSchema.safeParse({ fileName: 'บริการฟื้นฟู.csv', uploadId, rows }).success).toBe(true);
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId, rows: Array(1501).fill([Array(80).fill('x')].flat()) }).success).toBe(true);
  });
  it('rejects 1,502 rows, 81 cells, a long cell, a bad upload id, a bad name and an extra key', () => {
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId, rows: Array(1502).fill(['x']) }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId, rows: [Array(81).fill('x')] }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId, rows: [['x'.repeat(1001)]] }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId: 'abc', rows }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: '', uploadId, rows }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: 'a'.repeat(256), uploadId, rows }).success).toBe(false);
    expect(dpUploadSchema.safeParse({ fileName: 'a.csv', uploadId, rows, fy: 2569 }).success).toBe(false);
  });
});

describe('dpRemoveSchema', () => {
  it('takes one ปีงบ between 2500 and 2700 and nothing else', () => {
    expect(dpRemoveSchema.safeParse({ fy: 2569 }).success).toBe(true);
    expect(dpRemoveSchema.safeParse({ fy: 2499 }).success).toBe(false);
    expect(dpRemoveSchema.safeParse({ fy: 2701 }).success).toBe(false);
    expect(dpRemoveSchema.safeParse({ fy: 2569.5 }).success).toBe(false);
    expect(dpRemoveSchema.safeParse({ fy: '2569' }).success).toBe(false);
    expect(dpRemoveSchema.safeParse({ fy: 2569, all: true }).success).toBe(false);
  });
});

describe('imcUploadSchema', () => {
  const uploadId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const rows = [['REP No.', 'Trans ID'], [null, 'ชดเชย'], ['DDSA1', '69', 450, null]];
  it('accepts a register or REP part of up to 1,502 rows (two header rows and 1,500 data rows)', () => {
    expect(imcUploadSchema.safeParse({ kind: 'rep', fileName: 'REP.xlsx', uploadId, rows }).success).toBe(true);
    expect(imcUploadSchema.safeParse({ kind: 'register', fileName: 'ทะเบียน IMC.csv', uploadId, rows: Array(1502).fill(Array(80).fill('x')) }).success).toBe(true);
  });
  it('rejects another kind, 1,503 rows, 81 cells, a bad upload id and an extra key', () => {
    expect(imcUploadSchema.safeParse({ kind: 'service', fileName: 'a.csv', uploadId, rows }).success).toBe(false);
    expect(imcUploadSchema.safeParse({ kind: 'rep', fileName: 'a.csv', uploadId, rows: Array(1503).fill(['x']) }).success).toBe(false);
    expect(imcUploadSchema.safeParse({ kind: 'rep', fileName: 'a.csv', uploadId, rows: [Array(81).fill('x')] }).success).toBe(false);
    expect(imcUploadSchema.safeParse({ kind: 'rep', fileName: 'a.csv', uploadId: 'abc', rows }).success).toBe(false);
    expect(imcUploadSchema.safeParse({ kind: 'rep', fileName: 'a.csv', uploadId, rows, fy: 2569 }).success).toBe(false);
  });
});

describe('ofcUploadSchema', () => {
  it('accepts the sheets of one OFC REP or Statement as the browser read them', () => {
    expect(ofcUploadSchema.safeParse({ fileName: 'eclaim_11093_OPCS.xls', sheets: { Detail: [['REP', 'TRAN_ID']], 'Data Instrument': [['TRAN_ID', 8610, null]] } }).success).toBe(true);
  });
  it('rejects more than four sheets, more than 20,000 rows, an empty name and an extra key', () => {
    const sheet = [['x']];
    expect(ofcUploadSchema.safeParse({ fileName: 'a.xls', sheets: { a: sheet, b: sheet, c: sheet, d: sheet, e: sheet } }).success).toBe(false);
    expect(ofcUploadSchema.safeParse({ fileName: 'a.xls', sheets: { a: Array(20001).fill(['x']) } }).success).toBe(false);
    expect(ofcUploadSchema.safeParse({ fileName: ' ', sheets: { a: sheet } }).success).toBe(false);
    expect(ofcUploadSchema.safeParse({ fileName: 'a.xls', sheets: { a: sheet }, kind: 'rep' }).success).toBe(false);
  });
});

describe('ipdUploadSchema', () => {
  it('takes a REP Detail row of 120 cells and refuses too many sheets, cells or unknown keys', () => {
    const wide = Array.from({ length: 120 }, (_, at) => (at === 0 ? 'REP No.' : null));
    expect(ipdUploadSchema.safeParse({ fileName: 'eclaim_11093_IP.xls', sheets: { Detail: [wide] } }).success).toBe(true);
    const sheet = [['x']];
    expect(ipdUploadSchema.safeParse({ fileName: 'a.xls', sheets: Object.fromEntries(Array.from({ length: 17 }, (_, at) => [`s${at}`, sheet])) }).success).toBe(false);
    expect(ipdUploadSchema.safeParse({ fileName: 'a.xls', sheets: { a: [Array(201).fill(1)] } }).success).toBe(false);
    expect(ipdUploadSchema.safeParse({ fileName: 'a.xls', sheets: {} }).success).toBe(false);
    expect(ipdUploadSchema.safeParse({ fileName: 'a.xls', sheets: { a: sheet }, kind: 'rep' }).success).toBe(false);
  });
});
