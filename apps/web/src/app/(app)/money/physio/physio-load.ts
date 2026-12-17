import { summarizePhysio, ttmPresets, ttmRange, ttmRules, type PhysioSummary, type TtmPreset } from '@backoffice/core';
import type { Database } from '@backoffice/db';
import { bangkokToday } from '../../../../lib/bangkok-time';
import { physioService } from '../../../../lib/hosxp';
import { ttmSettingsFromEnv } from '../../../../lib/money/ttm-config';
import { readRuntimeValue } from '../../../../lib/runtime-env';

export type PhysioOutcome = { kind: 'data'; summary: PhysioSummary } | { kind: 'error'; code: 'NOT_CONFIGURED' | 'HOSXP_FAILED' };
export type PhysioPageData = { start: string; end: string; presets: TtmPreset[]; afterFrom: string; outcome: PhysioOutcome };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

/** The chosen range, fixed as on the แพทย์แผนไทย page; with none in the address, เดือนนี้ so the dashboard has a month to show. */
export function physioRange(params: Record<string, string | string[] | undefined>, today: string): { start: string; end: string } {
  if (!one(params.start) && !one(params.end)) return { start: `${today.slice(0, 8)}01`, end: today };
  return ttmRange({ start: one(params.start), end: one(params.end) }, today);
}

/** The range, its สิทธิ/นอกเวลา settings, and แผนก 015 read live from HOSxP. */
export async function loadPhysioPage(database: Database, params: Record<string, string | string[] | undefined>): Promise<PhysioPageData> {
  const today = bangkokToday();
  const { start, end } = physioRange(params, today);
  const rules = ttmRules(ttmSettingsFromEnv(readRuntimeValue));
  const loaded = await physioService(database).load(start, end, today);
  const outcome: PhysioOutcome = loaded.ok ? { kind: 'data', summary: summarizePhysio(loaded.data, rules) } : { kind: 'error', code: loaded.code };
  return { start, end, presets: ttmPresets(today), afterFrom: rules.afterHoursFrom, outcome };
}
