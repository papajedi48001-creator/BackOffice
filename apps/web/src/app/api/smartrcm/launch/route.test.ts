import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ config: vi.fn(), signIn: vi.fn(), database: vi.fn(), protector: vi.fn(), recordAudit: vi.fn(), query: vi.fn() }));
vi.mock('../../../../lib/smartrcm', async (importOriginal) => ({ ...await importOriginal<typeof import('../../../../lib/smartrcm')>(), smartRcmConfig: mocks.config }));
vi.mock('../../../../lib/session', async (importOriginal) => ({ ...await importOriginal<typeof import('../../../../lib/session')>(), readSignInMethod: mocks.signIn }));
vi.mock('../../../../lib/database', () => ({ getSharedDatabase: mocks.database }));
vi.mock('../../../../lib/national-id', () => ({ getNationalIdProtector: mocks.protector }));
vi.mock('@backoffice/core', async (importOriginal) => ({ ...await importOriginal<typeof import('@backoffice/core')>(), AuditService: class { recordAudit = mocks.recordAudit; } }));

import { GET } from './route';

const secret = 'x'.repeat(40);
const launch = (headers: Record<string, string> = {}) => GET(new Request('http://web:3000/api/smartrcm/launch', { headers: { cookie: 'backoffice_session=s', 'sec-fetch-site': 'same-origin', ...headers } }));
const ready = (method: string | null = 'PROVIDER') => {
  mocks.config.mockReturnValue({ secret, path: '/smartrcm' });
  mocks.signIn.mockResolvedValue({ personId: 'person-1', signInMethod: method });
  mocks.database.mockReturnValue({ query: mocks.query });
  mocks.query.mockResolvedValue([{ ciphertext: 'sealed', displayName: 'สมชาย ใจดี' }]);
  mocks.protector.mockReturnValue({ decrypt: (value: string) => (value === 'sealed' ? '1234567890121' : '') });
};
afterEach(() => vi.clearAllMocks());

describe('GET /api/smartrcm/launch', () => {
  it('is not found while the SmartRCM link is not configured', async () => {
    mocks.config.mockReturnValue(null);
    expect((await launch()).status).toBe(404);
  });

  it.each([[{ rsc: '1' }], [{ rsc: '1', 'next-router-prefetch': '1' }]])('answers a client-router fetch %j without a ticket, so the menu link does a full page load', async (headers) => {
    ready();
    const response = await launch(headers);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^text\/plain/);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(mocks.signIn).not.toHaveBeenCalled();
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it('refuses a launch started from another site', async () => {
    ready();
    const response = await launch({ 'sec-fetch-site': 'cross-site' });
    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('sends a signed-out visitor to the BackOffice sign-in page', async () => {
    ready();
    mocks.signIn.mockResolvedValue(null);
    const response = await launch();
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/');
  });

  it.each([['PASSWORD'], [null]])('sends a %s session to the normal SmartRCM sign-in without a ticket', async (method) => {
    ready(method);
    const response = await launch();
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/smartrcm/');
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it.each([['PROVIDER'], ['THAID']])('hands a %s session to SmartRCM with a one-minute ticket cookie scoped to its path', async (method) => {
    ready(method);
    const response = await launch();
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/smartrcm/sso');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const cookie = response.headers.getSetCookie().join('\n');
    expect(cookie).toMatch(/^smartrcm_sso=v1\.[\w-]+\.[\w-]+;/);
    expect(cookie).toMatch(/Path=\/smartrcm(;|$)/);
    expect(cookie).toMatch(/Max-Age=60/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toContain('1234567890121');
    expect(response.headers.get('location')).not.toContain('v1.');
    expect(mocks.recordAudit).toHaveBeenCalledWith({ actorPersonId: 'person-1', action: 'smartrcm.sso.launch', targetType: 'person', targetId: 'person-1', result: 'SUCCESS', metadata: { method } });
  });

  it('falls back to the normal SmartRCM sign-in when the national ID cannot be read', async () => {
    ready();
    mocks.protector.mockReturnValue(null);
    const response = await launch();
    expect(response.headers.get('location')).toBe('/smartrcm/');
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
