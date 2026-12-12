import { afterEach, describe, expect, it, vi } from 'vitest';
import { hashSessionToken } from '@backoffice/core';

const mocks = vi.hoisted(() => ({ getSharedDatabase: vi.fn(), isPasswordSignInOpen: vi.fn(async () => true) }));
vi.mock('./database', () => ({ getSharedDatabase: mocks.getSharedDatabase }));
vi.mock('./password-sign-in', () => ({ isPasswordSignInOpen: mocks.isPasswordSignInOpen }));

import { endSession, readPendingPasswordChange, readSession, sessionCookieName, startSession } from './session';

type Row = { id: string; tokenHash: string; personId: string; revoked: boolean; activeRole: string | null; mustChange?: number };

function fakeDatabase() {
  const sessions: Row[] = [];
  return {
    sessions,
    execute: vi.fn(async (sql: string, parameters: unknown[] = []) => {
      if (sql.startsWith('INSERT INTO user_session')) sessions.push({ id: String(parameters[0]), tokenHash: String(parameters[1]), personId: String(parameters[2]), revoked: false, activeRole: null });
      if (sql.startsWith('UPDATE user_session SET revoked_at')) sessions.filter((row) => row.id === parameters[0]).forEach((row) => { row.revoked = true; });
    }),
    query: vi.fn(async (sql: string, parameters: unknown[] = []) => {
      if (sql.includes('FROM user_session')) return sessions.filter((row) => row.tokenHash === parameters[0]).map((row) => ({ id: row.id, personId: row.personId, idleSeconds: 0, expired: 0, revoked: row.revoked ? 1 : 0, activeRole: row.activeRole, mustChange: row.mustChange ?? 0 }));
      if (sql.includes('FROM role_assignment')) return [{ name: 'hr-reader', organizationId: 'unit-a' }];
      return [];
    })
  };
}

function requestWithCookie(token?: string) {
  return new Request('http://localhost/dashboard', { headers: token ? { cookie: `other=1; ${sessionCookieName}=${token}` } : {} });
}

afterEach(() => vi.clearAllMocks());

describe('server-side session', () => {
  it('a reset password holds the session back only while password sign-in is open', async () => {
    const database = fakeDatabase();
    mocks.getSharedDatabase.mockReturnValue(database);
    const { token } = await startSession('person-a', 'PASSWORD');
    database.sessions[0]!.mustChange = 1;
    expect(await readSession(requestWithCookie(token))).toBeNull();
    expect(await readPendingPasswordChange(requestWithCookie(token))).toEqual({ personId: 'person-a' });
    mocks.isPasswordSignInOpen.mockResolvedValue(false);
    expect(await readSession(requestWithCookie(token))).toMatchObject({ authenticated: true, personId: 'person-a' });
    expect(await readPendingPasswordChange(requestWithCookie(token))).toBeNull();
    mocks.isPasswordSignInOpen.mockResolvedValue(true);
  });

  it('starts a session whose cookie value is never stored and resolves roles from the database', async () => {
    const database = fakeDatabase();
    mocks.getSharedDatabase.mockReturnValue(database);

    const { token, maxAgeSeconds } = await startSession('person-a', 'PASSWORD');

    expect(maxAgeSeconds).toBe(43_200);
    expect(database.sessions[0]?.tokenHash).toBe(hashSessionToken(token));
    expect(JSON.stringify(database.execute.mock.calls)).not.toContain(token);
    // One tier still needs a choice, so the person may work as บุคลากรทั่วไป instead.
    await expect(readSession(requestWithCookie(token))).resolves.toMatchObject({ activeRole: null, roleChoices: ['manager'], roleSelectionRequired: true, roles: [] });
    database.sessions[0]!.activeRole = 'manager';
    await expect(readSession(requestWithCookie(token))).resolves.toEqual({ authenticated: true, personId: 'person-a', roles: [{ name: 'hr-reader', organizationId: 'unit-a' }], dataOwnerModules: [], hospitalWideDataOwnerModules: [], activeRole: 'manager', roleChoices: ['manager'], roleSelectionRequired: false });
  });

  it('returns no session without a cookie, for an unknown token, or without a database', async () => {
    mocks.getSharedDatabase.mockReturnValue(fakeDatabase());
    await expect(readSession(requestWithCookie())).resolves.toBeNull();
    await expect(readSession(requestWithCookie('forged'))).resolves.toBeNull();
    mocks.getSharedDatabase.mockReturnValue(null);
    await expect(readSession(requestWithCookie('anything'))).resolves.toBeNull();
  });

  it('rejects a legacy signed cookie issued before server-side sessions', async () => {
    mocks.getSharedDatabase.mockReturnValue(fakeDatabase());
    const legacy = `${Buffer.from(JSON.stringify({ authenticated: true, personId: 'person-a', roles: [], dataOwnerModules: [] })).toString('base64url')}.signature`;
    await expect(readSession(requestWithCookie(legacy))).resolves.toBeNull();
  });

  it('ends a session so its token no longer resolves', async () => {
    mocks.getSharedDatabase.mockReturnValue(fakeDatabase());
    const { token } = await startSession('person-a', 'PASSWORD');

    await expect(endSession(requestWithCookie(token))).resolves.toBe('person-a');
    await expect(readSession(requestWithCookie(token))).resolves.toBeNull();
  });
});
