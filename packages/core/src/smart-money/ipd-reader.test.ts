import { describe, expect, it } from 'vitest';
import { isReadOnlySelect } from './hosxp-read-only';
import { ipdAdmissionQuery, ipdNameQuery } from './ipd-reader';

describe('ipdNameQuery', () => {
  it('reads HN and name by AN from ipt and patient with every AN bound', () => {
    const { sql, params } = ipdNameQuery(['690002494', '690002495']);
    expect(isReadOnlySelect(sql)).toBe(true);
    expect(params).toEqual(['690002494', '690002495']);
    expect(sql).toContain('FROM ipt i');
    expect(sql).toContain('LEFT JOIN patient p ON p.hn = i.hn');
    expect(sql).toContain('WHERE i.an IN (?, ?)');
    expect(sql).not.toContain('690002494');
  });
});

describe('ipdAdmissionQuery', () => {
  it('reads UC admissions discharged in the range from ipt, pttype and patient with the range and codes bound', () => {
    const { sql, params } = ipdAdmissionQuery('2025-10-01', '2026-09-30');
    expect(isReadOnlySelect(sql)).toBe(true);
    expect(params).toEqual(['2025-10-01', '2026-09-30', 'UCS', 'WEL', 'DIS']);
    expect(sql).toContain('FROM ipt i');
    expect(sql).toContain('JOIN pttype pt ON pt.pttype = i.pttype');
    expect(sql).toContain('LEFT JOIN patient p ON p.hn = i.hn');
    expect(sql).toContain('i.dchdate BETWEEN ? AND ?');
    expect(sql).toContain('pt.hipdata_code IN (?, ?, ?)');
    expect(sql).toContain('p.chwpart');
    expect(sql).not.toContain('2025-10-01');
  });
});
