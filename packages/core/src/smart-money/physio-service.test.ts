import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HosxpConnection } from '../holidays/hosxp-settings-service';
import { PhysioService } from './physio-service';

const connection: HosxpConnection = { host: 'hosxp.local', port: 3306, database: 'hos', user: 'reader', password: 'secret-pass', dateColumn: 'holiday_date', nameColumn: 'day_name' };
const empty = { visits: [], items: [], returningHns: [], previousVisits: 0, appointments: null };

describe('PhysioService', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('answers NOT_CONFIGURED without reading when there is no HOSxP connection', async () => {
    const reader = vi.fn();
    expect(await new PhysioService(async () => null, reader).load('2026-12-01', '2026-12-17', '2026-12-17')).toEqual({ ok: false, code: 'NOT_CONFIGURED' });
    expect(reader).not.toHaveBeenCalled();
  });

  it('passes the range and today to the reader and returns its rows', async () => {
    const reader = vi.fn(async () => empty);
    expect(await new PhysioService(async () => connection, reader).load('2026-12-01', '2026-12-17', '2026-12-17')).toEqual({ ok: true, data: empty });
    expect(reader).toHaveBeenCalledWith(connection, '2026-12-01', '2026-12-17', '2026-12-17');
  });

  it('answers HOSXP_FAILED and never logs connection details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reader = vi.fn(async () => { throw Object.assign(new Error(`Access denied for user 'reader'@'hosxp.local' (using password: secret-pass)`), { code: 'ER_ACCESS_DENIED_ERROR' }); });
    expect(await new PhysioService(async () => connection, reader).load('2026-12-01', '2026-12-17', '2026-12-17')).toEqual({ ok: false, code: 'HOSXP_FAILED' });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain('secret-pass');
    expect(logged).not.toContain('hosxp.local');
  });
});
