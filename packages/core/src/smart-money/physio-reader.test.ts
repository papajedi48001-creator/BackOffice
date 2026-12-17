import { describe, expect, it } from 'vitest';
import { isReadOnlySelect } from './hosxp-read-only';
import { PHYSIO_DEPCODE, physioPreviousRange, physioQueries } from './physio-reader';

describe('physioQueries', () => {
  it('reads แผนก 015 with every value bound, never inlined', () => {
    const q = physioQueries('2026-12-01', '2026-12-17', '2026-12-17');
    expect(PHYSIO_DEPCODE).toBe('015');
    for (const { sql } of Object.values(q)) { expect(isReadOnlySelect(sql)).toBe(true); expect(sql).not.toContain('015'); expect(sql).not.toContain('2026'); }
    expect(q.visits.sql).toContain('o.main_dep = ?');
    expect(q.visits.params).toEqual(['2026-12-01', '2026-12-17', '015', '2026-12-01', '2026-12-17', '015']);
    expect(q.items.params).toEqual(['2026-12-01', '2026-12-17', '015']);
    expect(q.returning.params).toEqual(['015', '2026-12-01', '2026-12-01', '2026-12-17', '015']);
    expect(q.previous.params).toEqual(['2026-11-14', '2026-11-30', '015']);
    expect(q.appointments.sql).toContain('FROM oapp');
    expect(q.appointments.params).toEqual(['015', '2026-12-01', '2026-12-16']);
  });

  it('counts appointments only up to yesterday, so today\'s are not missed yet', () => {
    expect(physioQueries('2026-12-01', '2026-12-31', '2026-12-17').appointments.params).toEqual(['015', '2026-12-01', '2026-12-16']);
    expect(physioQueries('2026-11-01', '2026-11-30', '2026-12-17').appointments.params).toEqual(['015', '2026-11-01', '2026-11-30']);
  });
});

describe('physioPreviousRange', () => {
  it('is the same number of days just before the range', () => {
    expect(physioPreviousRange('2026-12-17', '2026-12-17')).toEqual({ start: '2026-12-16', end: '2026-12-16' });
    expect(physioPreviousRange('2026-03-01', '2026-03-31')).toEqual({ start: '2026-01-29', end: '2026-02-28' });
  });
});
