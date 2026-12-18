import { describe, expect, it, vi } from 'vitest';
import { PHYSIO_SATISFACTION_CSV_URL } from '@backoffice/core';
import { readPhysioSatisfaction } from './physio-satisfaction';

const csv = '"ประทับเวลา","ด้าน [ก]","ด้าน [ข]"\n"17/12/2026, 12:35:20","5 = มากที่สุด","4"';

describe('readPhysioSatisfaction', () => {
  it('reads the sheet CSV and summarises the range', async () => {
    const fetcher = vi.fn(async () => new Response(csv, { status: 200 }));
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', fetcher)).toEqual({ responses: 1, average: 4.5, percent: 90 });
    expect(fetcher).toHaveBeenCalledWith(PHYSIO_SATISFACTION_CSV_URL, expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('gives null when the sheet cannot be read, logging only a code', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', vi.fn(async () => new Response('', { status: 403 })))).toBeNull();
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', vi.fn(async () => { throw new TypeError('fetch failed'); }))).toBeNull();
    expect(error).toHaveBeenCalledWith('[smart-money] physio satisfaction sheet unavailable', 'HTTP_403');
    expect(error).toHaveBeenCalledWith('[smart-money] physio satisfaction sheet unavailable', 'TypeError');
    error.mockRestore();
  });

  it('gives null for an HTML sign-in page instead of a CSV', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', vi.fn(async () => new Response('<!DOCTYPE html><html>', { status: 200, headers: { 'content-type': 'text/html' } })))).toBeNull();
    expect(error).toHaveBeenCalledWith('[smart-money] physio satisfaction sheet unavailable', 'NOT_CSV');
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', vi.fn(async () => new Response('"unterminated', { status: 200 })))).toBeNull();
    expect(await readPhysioSatisfaction('2026-12-01', '2026-12-31', vi.fn(async () => { throw 'boom'; }))).toBeNull();
    expect(error).toHaveBeenCalledWith('[smart-money] physio satisfaction sheet unavailable', 'UNKNOWN');
    error.mockRestore();
  });
});
