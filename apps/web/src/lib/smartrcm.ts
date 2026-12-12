import { createHmac, randomBytes } from 'node:crypto';
import { readRuntimeValue } from './runtime-env';

/**
 * Hand-off to SmartRCM On Web, served on the same host under SMARTRCM_PATH (default /smartrcm).
 * The ticket never carries the national ID, only HMAC(kCid, nationalId); SmartRCM matches it against the
 * CIDs of active HOSxP accounts. Format and keys must stay in step with SsoApi.cs in SmartRCM:
 *   v1.<base64url(json)>.<base64url(HMAC-SHA256(kSig, "v1." + payload))>
 *   kSig = HMAC(secret, "smartrcm-sso/sig"), kCid = HMAC(secret, "smartrcm-sso/cid")
 */
export interface SmartRcmConfig { secret: string; path: string }

export const smartRcmCookieName = 'smartrcm_sso';
const ticketSeconds = 60;

type Env = Record<string, string | undefined>;

/** Null (SmartRCM link off) unless SMARTRCM_SSO_SECRET (or SMARTRCM_SSO_SECRET_FILE) holds at least 32 characters. */
export function smartRcmConfig(env: Env | null = null): SmartRcmConfig | null {
  const read = (name: string) => (env ? env[name]?.trim() || undefined : readRuntimeValue(name));
  const secret = read('SMARTRCM_SSO_SECRET');
  if (!secret || secret.length < 32) return null;
  const path = `/${(read('SMARTRCM_PATH') ?? 'smartrcm').replace(/^\/+|\/+$/g, '')}`;
  return { secret, path };
}

const key = (secret: string, label: string) => createHmac('sha256', secret).update(label).digest();

export function smartRcmCidSubject(secret: string, nationalId: string): string {
  return createHmac('sha256', key(secret, 'smartrcm-sso/cid')).update(nationalId.trim()).digest('hex');
}

export function createSmartRcmTicket(input: { secret: string; nationalId: string; displayName: string | null; now?: Date; id?: string }): string {
  const iat = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: smartRcmCidSubject(input.secret, input.nationalId), name: input.displayName ?? '', iat, exp: iat + ticketSeconds, jti: input.id ?? randomBytes(16).toString('hex') }), 'utf8').toString('base64url');
  const signature = createHmac('sha256', key(input.secret, 'smartrcm-sso/sig')).update(`v1.${payload}`).digest('base64url');
  return `v1.${payload}.${signature}`;
}

export const smartRcmTicketSeconds = ticketSeconds;
