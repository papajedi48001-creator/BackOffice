import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createSmartRcmTicket, smartRcmCidSubject, smartRcmConfig } from './smartrcm';

const secret = 'x'.repeat(40);
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

describe('SmartRCM sign-in ticket', () => {
  it('derives the CID subject with the key SmartRCM uses (fixed vector)', () => {
    expect(smartRcmCidSubject(secret, '1234567890121')).toBe('cfb1f1ec56eb2348644b4fb037e88dd32ad8f7e7aa9d00c1d2d3f7181f991881');
  });

  it('signs v1.<payload> with the derived signing key and never carries the national ID', () => {
    const now = new Date('2026-12-13T01:00:00Z');
    const ticket = createSmartRcmTicket({ secret, nationalId: '1234567890121', displayName: 'สมชาย ใจดี', now, id: 'a'.repeat(32) });
    const [version, payload, signature] = ticket.split('.');

    expect(version).toBe('v1');
    const signingKey = createHmac('sha256', secret).update('smartrcm-sso/sig').digest();
    expect(signature).toBe(createHmac('sha256', signingKey).update(`v1.${payload}`).digest('base64url'));
    expect(decode(payload!)).toEqual({ sub: 'cfb1f1ec56eb2348644b4fb037e88dd32ad8f7e7aa9d00c1d2d3f7181f991881', name: 'สมชาย ใจดี', iat: 1797123600, exp: 1797123660, jti: 'a'.repeat(32) });
    expect(ticket).not.toContain('1234567890121');
  });

  it('gives each ticket a fresh random id', () => {
    const one = createSmartRcmTicket({ secret, nationalId: '1234567890121', displayName: null });
    const two = createSmartRcmTicket({ secret, nationalId: '1234567890121', displayName: null });
    expect(decode(one.split('.')[1]!).jti).not.toBe(decode(two.split('.')[1]!).jti);
  });
});

describe('smartRcmConfig', () => {
  it('is off without a secret of at least 32 characters', () => {
    expect(smartRcmConfig({})).toBeNull();
    expect(smartRcmConfig({ SMARTRCM_SSO_SECRET: 'short' })).toBeNull();
  });

  it('defaults the path to /smartrcm and normalises it', () => {
    expect(smartRcmConfig({ SMARTRCM_SSO_SECRET: secret })).toEqual({ secret, path: '/smartrcm' });
    expect(smartRcmConfig({ SMARTRCM_SSO_SECRET: secret, SMARTRCM_PATH: 'rcm/' })).toEqual({ secret, path: '/rcm' });
  });
});
