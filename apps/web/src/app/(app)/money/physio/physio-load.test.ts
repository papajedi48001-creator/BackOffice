import { describe, expect, it } from 'vitest';
import { physioRange } from './physio-load';

describe('physioRange', () => {
  it('opens on เดือนนี้ when the address has no range', () => {
    expect(physioRange({}, '2026-12-17')).toEqual({ start: '2026-12-01', end: '2026-12-17' });
  });
  it('keeps a chosen range, fixed the แพทย์แผนไทย way', () => {
    expect(physioRange({ start: '2026-12-10', end: '2026-12-05' }, '2026-12-17')).toEqual({ start: '2026-12-05', end: '2026-12-10' });
    expect(physioRange({ start: '2026-12-10' }, '2026-12-17')).toEqual({ start: '2026-12-10', end: '2026-12-10' });
  });
});
