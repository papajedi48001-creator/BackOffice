import { describe, expect, it } from 'vitest';
import { isReadOnlySelect } from './hosxp-read-only';
import { ipdNameQuery } from './ipd-reader';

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
