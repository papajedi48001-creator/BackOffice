import type { IpdGroup, IpdStatus } from '@backoffice/core';
import type { ImcTone } from './imc-views';

/** กลุ่มกองทุน in the order of the Gemini page: ในจังหวัด, Home ward, ต่างจังหวัด/สิทธิว่าง. */
export const IPD_GROUPS: readonly { key: IpdGroup; title: string; rule: string }[] = [
  { key: 'inside', title: 'UC IP วาริชภูมิและต่างอำเภอในจังหวัด', rule: 'อัตราจ่ายต่ำกว่า 9,600 บาท' },
  { key: 'homeward', title: 'Home ward', rule: 'Remark = HOMEWARD' },
  { key: 'outside', title: 'UC IP ต่างจังหวัดและสิทธิว่าง', rule: 'อัตราจ่าย 9,600 บาทขึ้นไป' }
];

/** How Monitor IPD names and colours each admission. */
export const IPD_STATUS: Readonly<Record<IpdStatus, { text: string; tone: ImcTone }>> = {
  error: { text: 'ติด Error', tone: 'bad' },
  waiting: { text: 'รอ Statement', tone: 'mute' },
  paid: { text: 'ได้รับแล้ว', tone: 'ok' }
};
export const IPD_STATUS_ORDER: readonly IpdStatus[] = ['error', 'waiting', 'paid'];

/** อัตราจ่าย without decimals when whole (`5,100`), else with two (`3,069.02`). */
export const ipdRate = (rate: number) => rate.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(rate) ? 0 : 2, maximumFractionDigits: 2 });
/** AdjRW to 4 places. */
export const ipdRw = (value: number) => (+value || 0).toLocaleString('th-TH', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** "✓ ชื่อไฟล์ (REP): 72 ราย · แทนที่ข้อมูลเดิม" after an upload. */
export function ipdUploadLine(fileName: string, answer: { kind: 'rep' | 'stm'; rows: number; replaced: boolean }): string {
  return `✓ ${fileName} (${answer.kind === 'rep' ? 'REP' : 'Statement'}): ${answer.rows.toLocaleString('en-US')} ราย${answer.replaced ? ' · แทนที่ข้อมูลเดิม' : ''}`;
}
