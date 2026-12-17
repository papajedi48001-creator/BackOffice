import type { AccessSubject } from '@backoffice/contracts';
import { ttmPeriodText, ttmPresets, ttmRange, type IpdLoad, type TtmPreset } from '@backoffice/core';
import type { Database } from '@backoffice/db';
import { bangkokToday } from '../../../../lib/bangkok-time';
import { ipdService } from '../../../../lib/hosxp';

export type IpdPageData = { start: string; end: string; presets: TtmPreset[]; periodText: string; loaded: Extract<IpdLoad, { ok: true }> | null };
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

/**
 * Monitor IPD: the range of วันจำหน่าย and the stored REP / Statement rows in it; null when refused. With no range in the URL
 * the page opens on ปีงบที่แล้ว, because Statements come months after discharge.
 */
export async function loadIpdPage(database: Database, subject: AccessSubject, params: Record<string, string | string[] | undefined>): Promise<IpdPageData> {
  const today = bangkokToday();
  const presets = ttmPresets(today);
  const lastYear = presets.find((preset) => preset.label === 'ปีงบที่แล้ว')!;
  const asked = one(params.start) || one(params.end);
  const { start, end } = asked ? ttmRange({ start: one(params.start), end: one(params.end) }, today) : lastYear;
  const loaded = await ipdService(database).load(subject, start, end);
  return { start, end, presets, periodText: ttmPeriodText(start, end), loaded: loaded.ok ? loaded : null };
}
