import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccessSubject, NhsoCell } from '@backoffice/contracts';
import { createDatabase, runMigrations } from '@backoffice/db';
import type { HosxpConnection } from '../holidays/hosxp-settings-service';
import { IpdService, type IpdAdmissionReader, type IpdDailyReader, type IpdNameReader } from './ipd-service';
import { MoneyMemberService } from './money-member-service';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;
const subject = (personId: string, role: string | null): AccessSubject => ({ authenticated: true, personId, roles: role ? [{ name: role, organizationId: null }] : [], dataOwnerModules: [], hospitalWideDataOwnerModules: [], activeRole: role ? 'manager' : 'employee' });
const at = (cells: Record<number, NhsoCell>, n: number): NhsoCell[] => { const row: NhsoCell[] = Array.from({ length: n }, () => null); for (const [k, v] of Object.entries(cells)) row[Number(k)] = v; return row; };

// Made-up names and IDs shaped like the IP REP and the IPUCS Statement.
const repFile = (net: number) => ({ fileName: 'eclaim_11093_IP_25690930.xls', sheets: { Detail: [
  at({ 0: 'REP No.', 2: 'TRAN_ID', 3: 'HN', 4: 'AN', 6: 'ชื่อ-สกุล', 8: 'วันเข้ารักษา', 9: 'วันจำหน่าย', 10: 'ชดเชยสุทธิ', 13: 'Error Code', 35: 'DRG', 40: 'รวมยอดเรียกเก็บ (1.3)', 43: 'อัตราจ่าย/Point', 48: 'AdjRW2', 114: 'Remark' }, 115),
  at({ 0: '690900337', 2: '826148417', 3: '000000001', 4: '690002494', 6: 'นาย ทดสอบ หนึ่ง', 8: '02/09/2026 15:35:00', 9: '07/09/2026 10:30:00', 10: net, 13: '-', 35: '03521', 40: 10123, 43: 3069.02, 48: '0.5907' }, 115),
  at({ 0: '690900337', 2: '826148418', 3: '000000002', 4: '690002495', 8: '01/09/2026 08:00:00', 9: '03/09/2026 09:00:00', 10: 4481.68, 13: '-', 35: '20512', 40: 230, 43: 5100, 48: '2.1968', 114: 'HOMEWARD' }, 115)
] } });
const stmFile = { fileName: 'STM_11093_IPUCS256810_01.xls', sheets: {
  'รายงานพึงรับ': [at({ 0: 'เลขที่เอกสาร 11093_IPUCS256810_01' }, 7), at({ 0: 'ประเภท', 2: 'จำนวนราย (ผ่าน A)', 3: 'ผลรวม ADJRW', 4: 'จ่ายชดเชย', 5: 'ยอดหักเงินเดือน สป.', 6: 'ยอดหักเงินเดือน adjrw paid*380' }, 7), at({ 0: 'ผู้ป่วยใน', 2: '1', 3: '0.5907', 4: 1812.87, 5: 500, 6: 0 }, 7)],
  'รายละเอียด(ข้อมูลปกติ) 1 IP': [
    at({ 0: 'REP', 2: 'TRAN_ID', 3: 'HN', 4: 'AN', 5: 'PID', 7: 'วันเข้ารักษา', 8: 'วันจำหน่าย', 9: 'MAININSCL', 11: 'เรียกเก็บ', 37: 'ยอดชดเชยทั้งสิ้น' }, 38),
    at({ 17: 'AdjRW2', 18: 'อัตราจ่าย', 19: 'เงินเดือน', 22: 'IP' }, 38), at({ 23: 'ยอดชดเชยที่จ่ายจริง' }, 38),
    at({ 0: '681000009', 2: '697864956', 3: '000000001', 4: '690002494', 5: null, 7: '02/09/2026 15:35:00', 8: '07/09/2026 10:30:00', 9: 'UCS', 11: '10,123.00', 17: '.5907', 18: '8,350.00', 19: '0.00', 23: '1,812.87', 37: 1812.87 }, 38)
  ]
} };
const connection = { host: 'hosxp' } as unknown as HosxpConnection;
const names: IpdNameReader = async (_connection, ans) => ans.filter((an) => an === '690002494').map((an) => ({ an, hn: '000000001', name: 'นาย ทดสอบ หนึ่ง' }));
const admissions: IpdAdmissionReader = async (_connection, start) => (start > '2026-09-30' ? [] : [
  { an: '690002494', hn: '000000001', name: 'นาย ทดสอบ หนึ่ง', dischargeDate: '2026-09-07', province: '47' },
  { an: '690002999', hn: '000000009', name: 'นาง ยังไม่ส่ง', dischargeDate: '2026-09-20', province: '40' }
]);

const daily: IpdDailyReader = async () => ({ wards: [{ ward: '01', name: 'หอผู้ป่วยในชาย', beds: 30, active: true }], patients: [{ an: '690003000', ward: '01', province: '47', regdate: '2026-09-30', dchdate: '', dchtype: '', summary: '' }] });
const brokenDaily: IpdDailyReader = async () => { throw Object.assign(new Error('no ward grant'), { code: 'ER_TABLEACCESS_DENIED_ERROR' }); };

describeWithDatabase('IpdService against MariaDB', () => {
  const database = databaseUrl ? createDatabase(databaseUrl) : undefined as never;
  const service = new IpdService(database, async () => connection, names, admissions, daily);
  let manager: string; let viewer: string; let outsider: string;
  const insertPerson = async (name: string) => {
    const id = randomUUID();
    await database.execute("INSERT INTO person (id, national_id_ciphertext, national_id_lookup, display_name, employment_status, created_at) VALUES (?, 'ciphertext', ?, ?, 'ACTIVE', UTC_TIMESTAMP())", [id, randomUUID(), `${name} ${id.slice(0, 8)}`]);
    return id;
  };

  beforeAll(async () => {
    await runMigrations(database);
    for (const table of ['money_ipd_rep', 'money_ipd_stm', 'money_ipd_stm_doc']) await database.execute(`DELETE FROM ${table}`);
    [manager, viewer, outsider] = await Promise.all([insertPerson('ผู้จัดการ'), insertPerson('ผู้ดู'), insertPerson('อื่น')]);
    await new MoneyMemberService(database).saveMember(subject(manager, 'money-manager'), { personId: viewer, pages: ['ipd'] });
    await new MoneyMemberService(database).saveMember(subject(manager, 'money-manager'), { personId: outsider, pages: ['fdh'] });
  });
  afterAll(async () => { await database.close(); });

  it('stores REP and Statement rows without names, HN or PID, replaces them on a second upload, and audits counts only', async () => {
    const boss = subject(manager, 'money-manager');
    expect(await service.upload(boss, repFile(0))).toEqual({ ok: true, kind: 'rep', rows: 2, replaced: false });
    expect(await service.upload(boss, repFile(1812.87))).toEqual({ ok: true, kind: 'rep', rows: 2, replaced: true });
    expect(await service.upload(boss, stmFile)).toEqual({ ok: true, kind: 'stm', rows: 1, replaced: false });
    expect(await service.upload(boss, stmFile)).toEqual({ ok: true, kind: 'stm', rows: 1, replaced: true });
    expect(await database.query('SELECT COUNT(*) AS n FROM money_ipd_rep')).toEqual([{ n: 2 }]);
    expect((await database.query<{ net: string }>("SELECT net FROM money_ipd_rep WHERE an = '690002494'"))[0]?.net).toBe('1812.87');
    const stored = JSON.stringify([...await database.query('SELECT * FROM money_ipd_rep'), ...await database.query('SELECT * FROM money_ipd_stm'), ...await database.query('SELECT * FROM money_ipd_stm_doc')]);
    expect(stored).not.toMatch(/ทดสอบ|000000001|000000002/);
    const audits = await database.query<{ metadata: string }>("SELECT metadata FROM audit_event WHERE action = 'money.ipd.upload' AND actor_person_id = ?", [manager]);
    expect(audits.map((audit) => JSON.parse(audit.metadata) as unknown)).toEqual(expect.arrayContaining([{ kind: 'rep', rows: 2, replaced: false }, { kind: 'stm', rows: 1, replaced: true }]));
  });

  it('refuses a wrong file and a non-manager upload', async () => {
    expect(await service.upload(subject(manager, 'money-manager'), { fileName: 'x.xls', sheets: { Sheet1: [['a']] } })).toMatchObject({ ok: false, code: 'INVALID_REPORT' });
    expect(await service.upload(subject(viewer, null), stmFile)).toEqual({ ok: false, code: 'FORBIDDEN' });
  });

  it('gives page members the admissions discharged in the range with names from HOSxP, and refuses others', async () => {
    const loaded = await service.load(subject(viewer, null), '2026-09-01', '2026-09-30');
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.names).toBe('ok');
    expect(loaded.summary.admissions.map((row) => [row.an, row.hn, row.name, row.status])).toEqual([['690002494', '000000001', 'นาย ทดสอบ หนึ่ง', 'paid'], ['690002495', '', '', 'waiting']]);
    expect(loaded.summary.stm).toMatchObject({ cases: 1, total: 1812.87, salaryDeduct: 500, net: 1312.87 });
    expect(loaded.overview.rows.map((row) => [row.an, row.status, row.group, row.inHosxp])).toEqual([['690002999', 'unsent', 'outside', true], ['690002494', 'paid', 'inside', true], ['690002495', 'waiting', 'homeward', false]]);
    expect(loaded.overview.total).toMatchObject({ base: 2, hosxp: 2, rep: 2, stm: 1, unsent: 1, paid: 1812.87 });
    expect(loaded.daily).toMatchObject({ today: '2026-09-30', admit: { total: 1, inside: 1 }, active: { total: 1, beds: 30, free: 29 } });
    expect(loaded.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const outside = await service.load(subject(viewer, null), '2026-10-01', '2026-10-31');
    expect(outside.ok && outside.summary.admissions).toEqual([]);
    expect(await service.load(subject(outsider, null), '2026-09-01', '2026-09-30')).toEqual({ ok: false, code: 'FORBIDDEN' });
  });

  it('still shows the money when HOSxP is not set up or fails', async () => {
    const none = await new IpdService(database, async () => null, names, admissions, daily).load(subject(viewer, null), '2026-09-01', '2026-09-30');
    expect(none.ok && [none.names, none.summary.admissions.length, none.daily]).toEqual(['not-configured', 2, null]);
    const noDaily = await new IpdService(database, async () => connection, names, admissions, brokenDaily).load(subject(viewer, null), '2026-09-01', '2026-09-30');
    expect(noDaily.ok && [noDaily.names, noDaily.daily, noDaily.overview.total.hosxp]).toEqual(['ok', null, 2]);
    const failing: IpdAdmissionReader = async () => { throw Object.assign(new Error('connect to secret-host'), { code: 'ECONNREFUSED' }); };
    const failed = await new IpdService(database, async () => connection, names, failing, daily).load(subject(viewer, null), '2026-09-01', '2026-09-30');
    expect(failed.ok && [failed.names, failed.summary.admissions[0]?.name, failed.overview.hosxp, failed.overview.total.base]).toEqual(['failed', '', 'failed', 2]);
  });
});
