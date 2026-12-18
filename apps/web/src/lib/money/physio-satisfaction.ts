import { parsePhysioSatisfaction, PHYSIO_SATISFACTION_CSV_URL, summarizePhysioSatisfaction, type PhysioSatisfaction } from '@backoffice/core';

type Fetcher = (url: string, init: RequestInit & { next?: { revalidate: number } }) => Promise<Response>;

/** ความพึงพอใจเฉลี่ย of the range from the PT Google Form sheet; null when the sheet cannot be read (5 s timeout, cached 5 minutes). */
export async function readPhysioSatisfaction(start: string, end: string, fetcher: Fetcher = fetch): Promise<PhysioSatisfaction | null> {
  try {
    const response = await fetcher(PHYSIO_SATISFACTION_CSV_URL, { signal: AbortSignal.timeout(5000), next: { revalidate: 300 } });
    if (!response.ok) throw Object.assign(new Error('sheet'), { code: `HTTP_${response.status}` });
    if ((response.headers.get('content-type') ?? '').includes('text/html')) throw Object.assign(new Error('sheet'), { code: 'NOT_CSV' });
    return summarizePhysioSatisfaction(parsePhysioSatisfaction(await response.text()), start, end);
  } catch (error) {
    const code = error instanceof Error ? ((error as { code?: unknown }).code ?? error.name) : 'UNKNOWN';
    console.error('[smart-money] physio satisfaction sheet unavailable', typeof code === 'string' ? code : 'UNKNOWN');
    return null;
  }
}
