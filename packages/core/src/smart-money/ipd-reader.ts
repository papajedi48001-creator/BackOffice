import { createDatabase } from '@backoffice/db';
import { hosxpConnectionUrl } from '../holidays/hosxp-settings-service';
import { isReadOnlySelect, withReadOnlyFallback } from './hosxp-read-only';
import type { IpdNameReader } from './ipd-service';
import { fixThaiText } from './thai-text';

const CHUNK = 500;

/** HN and ชื่อ-สกุล of each AN (`ipt` → `patient`); the ANs are bound, never inlined. */
export function ipdNameQuery(ans: readonly string[]): { sql: string; params: string[] } {
  const sql = `
    SELECT i.an, i.hn, CONCAT_WS(' ', p.pname, p.fname, p.lname) AS patient_name
      FROM ipt i
      LEFT JOIN patient p ON p.hn = i.hn
     WHERE i.an IN (${ans.map(() => '?').join(', ')})`;
  return { sql, params: [...ans] };
}

type Raw = Record<string, unknown>;
const plain = (value: unknown) => (value === null || value === undefined ? '' : String(value));

/** Names for Monitor IPD, in READ ONLY transactions on HOSxP, 500 ANs at a time. The URL holds the password, so it is never logged. */
export const readIpdNames: IpdNameReader = async (connection, ans) => {
  if (ans.length === 0) return [];
  const hosxp = createDatabase(hosxpConnectionUrl(connection));
  try {
    const out: { an: string; hn: string; name: string }[] = [];
    for (let at = 0; at < ans.length; at += CHUNK) {
      const { sql, params } = ipdNameQuery(ans.slice(at, at + CHUNK));
      if (!isReadOnlySelect(sql)) throw new Error('ipd: only SELECT is allowed');
      const rows = await withReadOnlyFallback(hosxp, (tx) => tx.query<Raw>(sql, params));
      for (const row of rows) out.push({ an: plain(row.an), hn: plain(row.hn), name: fixThaiText(plain(row.patient_name)).trim() });
    }
    return out;
  } finally { await hosxp.close(); }
};
