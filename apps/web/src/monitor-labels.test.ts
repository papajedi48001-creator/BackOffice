import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Menu, card and page titles write "Monitor" with a capital M (Monitor IPD, Monitor แพทย์แผนไทย...), never "monitor". */
function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const lowercaseLabel = /['"`>]monitor\s/;

describe('Monitor labels', () => {
  it('start with a capital M in the web app and the Thai strings', () => {
    const roots = [__dirname, join(__dirname, '../../../packages/i18n/src')];
    const offenders = roots.flatMap(sources).filter((file) => lowercaseLabel.test(readFileSync(file, 'utf8')));
    expect(offenders.map((file) => relative(__dirname, file))).toEqual([]);
  });
});
