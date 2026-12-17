import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDatabase, type Database } from '@backoffice/db';
import { parseHosxpUrl, type HosxpConnection } from '../holidays/hosxp-settings-service';
import { readPhysio } from './physio-reader';
import { seedFakeAppointments, seedFakeHosxp, seedFakeTtm } from './fixtures/fake-hosxp';

const adminUrl = process.env.DATABASE_ADMIN_URL;
const describeWithAdmin = adminUrl ? describe : describe.skip;

describeWithAdmin('readPhysio against a fake HOSxP schema', () => {
  const name = `hosxp_physio_${randomUUID().slice(0, 8)}`;
  let admin: Database; let hosxp: Database; let connection: HosxpConnection;

  beforeAll(async () => {
    admin = createDatabase(adminUrl!);
    await admin.execute(`CREATE DATABASE ${name}`);
    const url = new URL(adminUrl!); url.pathname = `/${name}`;
    hosxp = createDatabase(url.toString());
    connection = parseHosxpUrl(url.toString())!;
    const v = { diags: [] as string[], inc: [], paid: 0, rcpt: 0 };
    await seedFakeHosxp(hosxp, {
      patients: [['000001', 'นาย', 'สมชาย', 'ใจดี'], ['000002', 'นาง', 'สมศรี', 'มีสุข']],
      icd: [['M545', 'Low back pain'], ['M54', 'Dorsalgia']], paccountopd: [], paccounts: [],
      pttypes: [['89', 'บัตรทอง', 'UCS']], doctors: [['PT01', 'นักกายภาพ ก']],
      visits: [
        { ...v, vn: '691120000001', hn: '000001', vstdate: '2026-11-20', pttype: '89', mainDep: '015' },
        { ...v, vn: '691201000001', hn: '000001', vstdate: '2026-12-01', vsttime: '09:15:00', doctor: 'PT01', pttype: '89', mainDep: '015', diags: ['M545', 'Z000'] },
        { ...v, vn: '691201000002', hn: '000002', vstdate: '2026-12-01', vsttime: '16:30:00', pttype: '89', mainDep: '015', an: '690000123' },
        { ...v, vn: '691201000003', hn: '000002', vstdate: '2026-12-01', pttype: '89', mainDep: '001' },
        { ...v, vn: '691205000001', hn: '000002', vstdate: '2026-12-05', pttype: '89', mainDep: '001' }
      ]
    });
    await seedFakeTtm(hosxp, {
      types: [], doctors: [], treatments: [], services: [],
      incomes: [['12', 'ค่ากายภาพบำบัด'], ['03', 'ค่ายา']], drugs: [['1000001', 'Ibuprofen 400']], nondrugs: [['3000001', 'Ultrasound therapy']],
      charges: [
        { vn: '691201000001', icode: '3000001', income: '12', qty: 1, price: 150 },
        { vn: '691201000001', icode: '3000001', income: '12', qty: 1, price: 50 },
        { vn: '691201000001', icode: '1000001', income: '03', qty: 10, price: 30 },
        { vn: '691201000003', icode: '3000001', income: '12', qty: 1, price: 999 }
      ]
    });
    await seedFakeAppointments(hosxp, [['000001', '2026-12-01', '015'], ['000002', '2026-12-03', '015'], ['000002', '2026-12-05', '001'], ['000001', '2026-12-30', '015']]);
  });
  afterAll(async () => { await hosxp?.close(); await admin.execute(`DROP DATABASE IF EXISTS ${name}`); await admin.close(); });

  it('reads แผนก 015 visits, their charge lines, returning HNs, the previous count and appointments up to today', async () => {
    const data = await readPhysio(connection, '2026-12-01', '2026-12-31', '2026-12-17');
    expect(data.visits).toEqual([
      { vn: '691201000001', hn: '000001', date: '2026-12-01', time: '09:15:00', an: '', pttype: '89', pttypeName: 'บัตรทอง', hipdata: 'UCS', doctorName: 'นักกายภาพ ก', patientName: 'นายสมชาย ใจดี', pdx: 'M545', pdxName: 'Low back pain', pdxGroup: 'M54', pdxGroupName: 'Dorsalgia' },
      { vn: '691201000002', hn: '000002', date: '2026-12-01', time: '16:30:00', an: '690000123', pttype: '89', pttypeName: 'บัตรทอง', hipdata: 'UCS', doctorName: '', patientName: 'นางสมศรี มีสุข', pdx: '', pdxName: '', pdxGroup: '', pdxGroupName: '' }
    ]);
    const items = [...data.items].sort((a, b) => (a.icode < b.icode ? -1 : 1));
    expect(items).toEqual([
      { vn: '691201000001', icode: '1000001', income: '03', incomeName: 'ค่ายา', itemName: 'Ibuprofen 400', isDrug: true, qty: 10, amount: 30 },
      { vn: '691201000001', icode: '3000001', income: '12', incomeName: 'ค่ากายภาพบำบัด', itemName: 'Ultrasound therapy', isDrug: false, qty: 2, amount: 200 }
    ]);
    expect(data.returningHns).toEqual(['000001']);
    expect(data.previousVisits).toBe(1);
    expect(data.appointments).toEqual({ total: 2, missed: 1 });
  });

  it('still reads the page with no appointments when HOSxP has no oapp it can read', async () => {
    await hosxp.execute('DROP TABLE oapp');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const data = await readPhysio(connection, '2026-12-01', '2026-12-31', '2026-12-17');
    expect(data.visits).toHaveLength(2);
    expect(data.appointments).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain(name);
    log.mockRestore();
  });
});
