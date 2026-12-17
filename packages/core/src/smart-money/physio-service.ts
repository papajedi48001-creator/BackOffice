import type { HosxpConnection } from '../holidays/hosxp-settings-service';
import type { PhysioData } from './physio-summary';

export type PhysioReader = (connection: HosxpConnection, start: string, end: string, today: string) => Promise<PhysioData>;
export type PhysioLoad = { ok: true; data: PhysioData } | { ok: false; code: 'NOT_CONFIGURED' | 'HOSXP_FAILED' };

/** งานกายภาพบำบัด straight from HOSxP through the connection under ตั้งค่าการเชื่อมต่อ; nothing is stored. */
export class PhysioService {
  constructor(private readonly resolveConnection: () => Promise<HosxpConnection | null>, private readonly reader: PhysioReader) {}

  async load(start: string, end: string, today: string): Promise<PhysioLoad> {
    const connection = await this.resolveConnection();
    if (!connection) return { ok: false, code: 'NOT_CONFIGURED' };
    try {
      return { ok: true, data: await this.reader(connection, start, end, today) };
    } catch (error) {
      // The driver's message can name the host and user, so only its code is logged.
      const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : 'UNKNOWN';
      console.error('[smart-money] physio HOSxP read failed', code);
      return { ok: false, code: 'HOSXP_FAILED' };
    }
  }
}
