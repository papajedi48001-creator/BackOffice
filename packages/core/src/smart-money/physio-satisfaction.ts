import { parseCsv } from '../hr/csv';

/** The PT Google Form responses sheet, read as CSV through the public gviz endpoint (shared "anyone with the link"). */
export const PHYSIO_SATISFACTION_CSV_URL = 'https://docs.google.com/spreadsheets/d/1SfligOea-kwlqCzh2zqsQdqsHZyEVVRhVezlKnqs-3o/gviz/tq?tqx=out:csv&headers=1&gid=289716400';

/** One แบบประเมิน: its Bangkok date and the 1–5 answers of the rating grid. Free-text answers are never kept. */
export interface PhysioSatisfactionResponse { date: string; scores: number[] }
export interface PhysioSatisfaction { responses: number; average: number; percent: number }

const stamp = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const score = /^\s*([1-5])(?!\d)/;

/** The responses that carry at least one score (none when no `[..]` column exists or a date is impossible, e.g. a month-first locale): ประทับเวลา `d/M/yyyy, H:mm:ss` (a Buddhist year is converted) and every `[..]` rating column. */
export function parsePhysioSatisfaction(csv: string): PhysioSatisfactionResponse[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header) return [];
  const ratingColumns = header.flatMap((name, index) => (/\[.+\]/.test(name) ? [index] : []));
  return rows.flatMap((cells) => {
    const at = stamp.exec(cells[0] ?? '');
    if (!at) return [];
    const [day, month] = [Number(at[1]), Number(at[2])];
    if (month < 1 || month > 12 || day < 1 || day > 31) return [];
    const year = Number(at[3]) > 2400 ? Number(at[3]) - 543 : Number(at[3]);
    const date = `${year}-${at[2]!.padStart(2, '0')}-${at[1]!.padStart(2, '0')}`;
    const scores = ratingColumns.flatMap((index) => { const match = score.exec(cells[index] ?? ''); return match ? [Number(match[1])] : []; });
    return scores.length > 0 ? [{ date, scores }] : [];
  });
}

/** ความพึงพอใจเฉลี่ย: the mean of every score answered in the range (dates inclusive), out of 5 and as a percent. */
export function summarizePhysioSatisfaction(rows: PhysioSatisfactionResponse[], start: string, end: string): PhysioSatisfaction {
  const inRange = rows.filter((row) => row.date >= start && row.date <= end);
  const scores = inRange.flatMap((row) => row.scores);
  if (scores.length === 0) return { responses: inRange.length, average: 0, percent: 0 };
  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return { responses: inRange.length, average: Math.round(mean * 100) / 100, percent: Math.round((mean / 5) * 100) };
}
