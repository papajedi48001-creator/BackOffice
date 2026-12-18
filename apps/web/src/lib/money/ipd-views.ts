import type { IpdGroup, IpdOverviewStatus, IpdStatus } from '@backoffice/core';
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

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** `2026-09` → `ก.ย. 69` for the monthly chart. */
export const ipdMonth = (month: string) => { const [y, m] = month.split('-').map(Number) as [number, number]; return `${TH_MONTHS[m - 1] ?? ''} ${String(y + 543).slice(2)}`; };
/** Whole baht with ฿, as on the Gemini page. */
export const ipdBaht = (value: number) => `฿${Math.round(+value || 0).toLocaleString('en-US')}`;
/** Share in %, `digits` places; 0 when there is no whole. */
export const ipdShare = (part: number, whole: number, digits = 1) => `${whole ? ((part / whole) * 100).toFixed(digits) : (0).toFixed(digits)}%`;

/** The three กลุ่มสิทธิ of the ภาพรวม tab, in the Gemini order and colours. */
export const IPD_OVERVIEW_GROUPS: readonly { key: IpdGroup; tab: string; tag: string; title: string; short: string }[] = [
  { key: 'inside', tab: '1. UC IP วาริชภูมิและต่างอำเภอในจังหวัด', tag: 'กลุ่มสิทธิที่ 1 (ในจังหวัด)', title: 'ยอดรายรับ UC IP วาริชภูมิและต่างอำเภอภายในจังหวัด', short: 'UC IP ในจังหวัด' },
  { key: 'outside', tab: '2. UC IP ต่างจังหวัดและสิทธิว่าง', tag: 'กลุ่มสิทธิที่ 2 (ต่างจังหวัด/ว่าง)', title: 'ยอดรายรับ UC IP ต่างจังหวัดและสิทธิว่าง', short: 'UC IP ต่างจังหวัด/สิทธิว่าง' },
  { key: 'homeward', tab: '3. Home ward (ดูแลผู้ป่วยในที่บ้าน)', tag: 'กลุ่มสิทธิที่ 3 (Home ward)', title: 'ยอดรายรับ Home ward (ดูแลผู้ป่วยในที่บ้าน)', short: 'Home ward' }
];
/** สถานะของ AN ในรายการชนข้อมูล. */
export const IPD_OVERVIEW_STATUS: Readonly<Record<IpdOverviewStatus, string>> = { paid: 'ได้รับโอนแล้ว', waiting: 'ส่ง REP แล้ว รอ STM', error: 'ติด C / รอแก้', unsent: 'ยังไม่ส่ง REP' };
