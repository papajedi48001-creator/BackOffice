import { NextResponse } from 'next/server';
import { AuditService, DatabaseAuditRepository } from '@backoffice/core';
import { getSharedDatabase } from '../../../../lib/database';
import { getNationalIdProtector } from '../../../../lib/national-id';
import { readSignInMethod } from '../../../../lib/session';
import { createSmartRcmTicket, smartRcmConfig, smartRcmCookieName, smartRcmTicketSeconds } from '../../../../lib/smartrcm';

/** A relative Location: behind the proxy request.url is the container's own address. */
function goTo(location: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { location, 'cache-control': 'no-store' } });
}

/**
 * เมนู SmartRCM: a person who signed in with Provider ID or ThaID goes straight into SmartRCM On Web
 * (same host, under the configured path) with a one-minute signed ticket in a cookie only that path receives.
 * Anyone else lands on SmartRCM's own sign-in page. The national ID never leaves this server in clear.
 */
export async function GET(request: Request): Promise<Response> {
  const config = smartRcmConfig();
  if (!config) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  // The menu is a Next.js <Link>: its prefetch and client-router fetches carry an RSC header. They get a plain
  // response with no side effects, which makes the router fall back to a full page load of this URL.
  if (request.headers.has('rsc') || request.headers.has('next-router-prefetch')) return new NextResponse('', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  // A top-level click from BackOffice itself (or a typed URL) only; another site must not start a hand-off.
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const signIn = await readSignInMethod(request);
  if (!signIn) return goTo('/');
  const smartRcmHome = `${config.path}/`;
  if (signIn.signInMethod !== 'PROVIDER' && signIn.signInMethod !== 'THAID') return goTo(smartRcmHome);
  const database = getSharedDatabase();
  const protector = getNationalIdProtector();
  if (!database || !protector) return goTo(smartRcmHome);
  let nationalId: string;
  let displayName: string | null;
  try {
    const row = (await database.query<{ ciphertext: string; displayName: string | null }>('SELECT national_id_ciphertext AS ciphertext, display_name AS displayName FROM person WHERE id = ? AND deleted_at IS NULL LIMIT 1', [signIn.personId]))[0];
    if (!row) return goTo(smartRcmHome);
    nationalId = protector.decrypt(row.ciphertext);
    displayName = row.displayName;
  } catch {
    console.error('smartrcm launch failed', 'NATIONAL_ID');
    return goTo(smartRcmHome);
  }
  if (!/^\d{13}$/.test(nationalId)) return goTo(smartRcmHome);
  try {
    await new AuditService(new DatabaseAuditRepository(database)).recordAudit({ actorPersonId: signIn.personId, action: 'smartrcm.sso.launch', targetType: 'person', targetId: signIn.personId, result: 'SUCCESS', metadata: { method: signIn.signInMethod } });
  } catch {
    // No hand-off without its audit record.
    return goTo(smartRcmHome);
  }
  const response = goTo(`${config.path}/sso`);
  response.cookies.set(smartRcmCookieName, createSmartRcmTicket({ secret: config.secret, nationalId, displayName }), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: config.path, maxAge: smartRcmTicketSeconds });
  return response;
}
