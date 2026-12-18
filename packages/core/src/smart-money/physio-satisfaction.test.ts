import { describe, expect, it } from 'vitest';
import { parsePhysioSatisfaction, summarizePhysioSatisfaction } from './physio-satisfaction';

// Made-up answers in the shape of the PT Google Form responses sheet.
const header = '"ประทับเวลา","ผู้ตอบแบบสอบถาม","สิทธิ","ด้านกระบวนการ [ความชัดเจนของป้าย]","ด้านบุคลากร [ความสุภาพ]","ด้านภาพรวม [ความพึงพอใจโดยรวม]","สิ่งที่ประทับใจ"';
const csv = [
  header,
  '"17/12/2026, 12:35:20","ผู้ป่วย","UC","5 = 😍มากที่สุด","5 =😍มากที่สุด","4 = มาก","ดีมาก, ประทับใจ"',
  '"18/12/2026, 08:05:00","ญาติ","UC","3 = ปานกลาง","4 = มาก","",""',
  '"18/12/2569, 16:00:00","ผู้ป่วย","OFC","2","1 = น้อยที่สุด","5","-"',
  '"30/11/2026, 09:00:00","ผู้ป่วย","UC","5","5","5",""',
  '"","","","","","",""'
].join('\n');

describe('parsePhysioSatisfaction', () => {
  it('keeps each response with its Bangkok date and the 1–5 scores of the [..] columns only', () => {
    expect(parsePhysioSatisfaction(csv)).toEqual([
      { date: '2026-12-17', scores: [5, 5, 4] },
      { date: '2026-12-18', scores: [3, 4] },
      { date: '2026-12-18', scores: [2, 1, 5] },
      { date: '2026-11-30', scores: [5, 5, 5] }
    ]);
  });

  it('drops answers with no score, impossible dates, and everything when no [..] column exists', () => {
    expect(parsePhysioSatisfaction([header, '"17/12/2026, 10:00:00","ผู้ป่วย","UC","","-","","x"', '"12/17/2026, 10:00:00","ผู้ป่วย","UC","5","5","5",""'].join('\n'))).toEqual([]);
    expect(parsePhysioSatisfaction('"ประทับเวลา","คะแนน"\n"17/12/2026, 10:00:00","5"')).toEqual([]);
  });

  it('returns nothing for an empty or header-only sheet', () => {
    expect(parsePhysioSatisfaction('')).toEqual([]);
    expect(parsePhysioSatisfaction(header)).toEqual([]);
  });
});

describe('summarizePhysioSatisfaction', () => {
  const rows = parsePhysioSatisfaction(csv);

  it('averages every score of the responses in the range', () => {
    expect(summarizePhysioSatisfaction(rows, '2026-12-01', '2026-12-31')).toEqual({ responses: 3, average: 3.63, percent: 73 });
    expect(summarizePhysioSatisfaction(rows, '2026-12-17', '2026-12-17')).toEqual({ responses: 1, average: 4.67, percent: 93 });
  });

  it('reports no responses in an empty range', () => {
    expect(summarizePhysioSatisfaction(rows, '2026-10-01', '2026-10-31')).toEqual({ responses: 0, average: 0, percent: 0 });
  });
});
