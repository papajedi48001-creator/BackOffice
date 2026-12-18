'use client';

import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import type { PhysioItemKind, PhysioPeriodType, PhysioSatisfaction, PhysioSummary, PhysioVisitRow, TtmPreset } from '@backoffice/core';
import { formatBangkokDateOnly } from '../../../../lib/bangkok-time';
import { ttmBaht, ttmDefaultPeriod, ttmNum, ttmPeriodLabel } from '../../../../lib/money/ttm-views';
import { TtmFilter } from '../ttm/ttm-filter';
import { PhysioHero } from './physio-hero';
import type { PhysioOutcome } from './physio-load';

export interface PhysioDashboardProps { start: string; end: string; presets: readonly TtmPreset[]; afterFrom: string; showConnectionLink: boolean; outcome: PhysioOutcome; satisfaction: PhysioSatisfaction | null }

const PERIODS: Record<PhysioPeriodType, string> = { day: 'รายวัน', month: 'รายเดือน', fy: 'รายปีงบ' };
const KIND_NAMES: Record<PhysioItemKind, string> = { manual: 'Manual Therapy', modality: 'Modality', opd_fee: 'ค่าบริการ OPD', drug: 'ยา/เวชภัณฑ์' };
const HOSPITAL = 'โรงพยาบาลวาริชภูมิ';

/** Monitor กายภาพบำบัด: the dashboard (แบบ A2) under the date card, then the แพทย์แผนไทย-style report of แผนก 015. */
export function PhysioDashboard({ start, end, presets, afterFrom, showConnectionLink, outcome, satisfaction }: PhysioDashboardProps) {
  const summary = outcome.kind === 'data' ? outcome.summary : null;
  const single = start === end;
  return <section className="money-ttm money-physio">
    <h2 className="visually-hidden">Monitor กายภาพบำบัด</h2>
    <TtmFilter key={`filter-${start}|${end}`} path="/money/physio" start={start} end={end} presets={presets} />
    {summary && summary.visits > 0 && <PhysioHero key={`hero-${start}|${end}`} summary={summary} satisfaction={satisfaction} />}
    <header className="ttm-banner">
      <div><h3>สรุปผลการดำเนินงาน{single ? 'ประจำวัน' : ''}</h3><p>งานกายภาพบำบัด (แผนก 015) · {HOSPITAL}</p></div>
      <p className="ttm-date">{single ? formatBangkokDateOnly(start) : `${formatBangkokDateOnly(start)} – ${formatBangkokDateOnly(end)}`}</p>
    </header>
    {outcome.kind === 'error'
      ? (outcome.code === 'NOT_CONFIGURED'
        ? <p className="money-alert" role="alert">ยังไม่ได้ตั้งค่าการเชื่อมต่อ HOSxP{showConnectionLink && <> · <Link href="/admin/connections">ตั้งค่าการเชื่อมต่อ</Link></>}</p>
        : <p className="money-alert" role="alert">ดึงข้อมูลจาก HOSxP ไม่สำเร็จ ลองใหม่อีกครั้ง</p>)
      : summary!.visits === 0
        ? <p className="money-empty">ไม่พบผู้รับบริการกายภาพบำบัด (แผนก 015) ในช่วงวันที่ที่เลือก</p>
        : <PhysioBody key={`body-${start}|${end}`} summary={summary!} start={start} end={end} single={single} afterFrom={afterFrom} />}
  </section>;
}

function PhysioBody({ summary: s, start, end, single, afterFrom }: { summary: PhysioSummary; start: string; end: string; single: boolean; afterFrom: string }) {
  const groups = s.groups.filter((group) => group.key !== 'other' || group.patients > 0);
  const tops = [['ผู้รับบริการทั้งหมด', s.all], ['บริการผู้ป่วยใน (IPD)', s.ipd], [`บริการนอกเวลา (หลัง ${afterFrom} น.)`, s.afterHours]] as const;
  return <>
    <div className="ttm-main">
      <section className="money-card ttm-report" aria-label="สรุปผลการดำเนินงานตามสิทธิ">
        <div className="money-table-wrap"><table className="ttm-table" aria-label="สรุปตามสิทธิการรักษา">
          <thead><tr><th>สิทธิการรักษา</th><th className="money-number">จำนวนคน <small>(ราย)</small></th><th className="money-number">ค่าหัตถการ/บริการกายภาพ <small>(บาท)</small></th><th className="money-number">ค่ายา/เวชภัณฑ์ <small>(บาท)</small></th><th className="money-number">รวมค่าบริการทั้งหมด <small>(บาท)</small></th></tr></thead>
          <tbody>
            {tops.map(([label, row]) => <tr key={label} className="is-head-row"><td>{label}</td><td className="money-number">{ttmNum(row.patients)} คน</td><td className="money-number">{ttmBaht(row.procedure)}</td><td className="money-number">{ttmBaht(row.drug)}</td><td className="money-number">{ttmBaht(row.total)}</td></tr>)}
            {groups.map((group) => <tr key={group.key}><td>{group.name}</td><td className="money-number">{ttmNum(group.patients)}</td><td className="money-number">{ttmBaht(group.procedure)}</td><td className="money-number">{ttmBaht(group.drug)}</td><td className="money-number is-total">{ttmBaht(group.total)}</td></tr>)}
          </tbody>
          <tfoot><tr><th>รวมทั้งสิ้น</th><th className="money-number">{ttmNum(s.patients)}</th><th className="money-number">{ttmBaht(s.totals.procedure)}</th><th className="money-number">{ttmBaht(s.totals.drug)}</th><th className="money-number is-grand">{ttmBaht(s.totals.grand)}</th></tr></tfoot>
        </table></div>
      </section>
      <aside className="ttm-kpis" aria-label="สรุป">
        <div className="money-kpi is-navy"><span>ผู้รับบริการทั้งหมด</span><strong>{ttmNum(s.patients)} <em>ราย</em></strong><small>{`${ttmNum(s.visits)} visit`}</small></div>
        <div className="money-kpi is-gold"><span>บริการผู้ป่วยใน (IPD)</span><strong>{ttmNum(s.ipd.patients)} <em>ราย</em></strong></div>
        <div className="money-kpi is-violet"><span>{`บริการนอกเวลา (หลัง ${afterFrom} น.)`}</span><strong>{ttmNum(s.afterHours.patients)} <em>ราย</em></strong></div>
        <div className="money-kpi"><span>ค่าหัตถการ/บริการกายภาพ</span><strong>{ttmBaht(s.totals.procedure)} <em>บาท</em></strong></div>
        <div className="money-kpi is-muted"><span>ค่ายา/เวชภัณฑ์</span><strong>{ttmBaht(s.totals.drug)} <em>บาท</em></strong></div>
        <div className="money-kpi is-accent"><span>รวมค่าบริการทั้งหมด</span><strong>{ttmBaht(s.totals.grand)} <em>บาท</em></strong></div>
      </aside>
    </div>

    {!single && <PhysioPeriods summary={s} start={start} end={end} />}

    <div className="money-grid-2 physio-split">
      <section className="money-card">
        <h3>ผู้ให้บริการ</h3>
        <div className="money-table-wrap"><table aria-label="ผู้ให้บริการ">
          <thead><tr><th>ผู้ให้บริการ</th><th className="money-number">visit</th><th className="money-number">คน</th></tr></thead>
          <tbody>{s.doctors.map((row) => <tr key={row.name}><td>{row.name}</td><td className="money-number">{ttmNum(row.visits)}</td><td className="money-number">{ttmNum(row.patients)}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="money-card">
        <h3>รายการค่าบริการ <small>(เรียงตามจำนวน visit)</small></h3>
        <div className="money-table-wrap is-tall"><table aria-label="รายการค่าบริการ">
          <thead><tr><th>รหัส</th><th>รายการ</th><th>หมวด</th><th className="money-number">visit</th><th className="money-number">จำนวน</th><th className="money-number">บาท</th></tr></thead>
          <tbody>{s.items.map((row) => <tr key={row.icode}><td>{row.icode}</td><td>{row.name}</td><td>{KIND_NAMES[row.kind]}</td><td className="money-number">{ttmNum(row.visits)}</td><td className="money-number">{ttmNum(row.qty)}</td><td className="money-number">{ttmBaht(row.amount)}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>

    <PhysioVisits summary={s} />
  </>;
}

/** สรุปตามช่วงเวลา: รายวัน / รายเดือน / รายปีงบ. */
function PhysioPeriods({ summary: s, start, end }: { summary: PhysioSummary; start: string; end: string }) {
  const [current, setCurrent] = useState<PhysioPeriodType>(() => ttmDefaultPeriod(start, end));
  const list = s.periods[current];
  return <section className="money-card">
    <div className="money-card-head">
      <h3>สรุปตามช่วงเวลา <small>({ttmNum(list.length)} ช่วง)</small></h3>
      <div className="money-segmented" role="group" aria-label="ช่วงเวลา">{(Object.keys(PERIODS) as PhysioPeriodType[]).map((key) => <button key={key} type="button" className={key === current ? 'is-active' : undefined} aria-pressed={key === current} onClick={() => setCurrent(key)}>{PERIODS[key]}</button>)}</div>
    </div>
    <div className="money-table-wrap ttm-period-table"><table aria-label={`สรุป${PERIODS[current]}`}>
      <thead><tr><th>ช่วงเวลา</th><th className="money-number">visit</th><th className="money-number">ผู้รับบริการ</th><th className="money-number">ค่าหัตถการ/บริการ</th><th className="money-number">ค่ายา/เวชภัณฑ์</th><th className="money-number">รวม</th></tr></thead>
      <tbody>{list.map((row) => <tr key={row.key}><td className="money-nowrap">{ttmPeriodLabel(current, row.key)}</td><td className="money-number">{ttmNum(row.visits)}</td><td className="money-number">{ttmNum(row.patients)}</td><td className="money-number">{ttmBaht(row.procedure)}</td><td className="money-number">{ttmBaht(row.drug)}</td><td className="money-number is-total">{ttmBaht(row.total)}</td></tr>)}</tbody>
      <tfoot><tr><th>รวม</th><th className="money-number">{ttmNum(s.visits)}</th><th className="money-number">{ttmNum(s.patients)}</th><th className="money-number">{ttmBaht(s.totals.procedure)}</th><th className="money-number">{ttmBaht(s.totals.drug)}</th><th className="money-number is-grand">{ttmBaht(s.totals.grand)}</th></tr></tfoot>
    </table></div>
  </section>;
}

const searchText = (row: PhysioVisitRow) => [formatBangkokDateOnly(row.date), row.time.slice(0, 5), row.hn, row.patientName, row.ipd ? 'IPD' : '', row.afterHours ? 'นอกเวลา' : '', row.rightName, row.pttype, row.pttypeName, row.diagnosis, row.doctorName, ttmBaht(row.total)].join(' ').toLowerCase();

/** รายชื่อผู้รับบริการ with a search box; searching stays in the browser. */
function PhysioVisits({ summary: s }: { summary: PhysioSummary }) {
  const ids = useId();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => { const words = query.trim().toLowerCase(); return words ? s.visitList.filter((row) => searchText(row).includes(words)) : s.visitList; }, [s.visitList, query]);
  return <section className="money-card">
    <div className="money-card-head">
      <h3>รายชื่อผู้รับบริการ ({ttmNum(s.visits)} visit)</h3>
      <div className="money-table-filters">
        <label className="visually-hidden" htmlFor={`${ids}-q`}>ค้นหาผู้รับบริการ</label>
        <input id={`${ids}-q`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหา HN / ชื่อ / สิทธิ / การวินิจฉัย / ผู้ให้บริการ" />
      </div>
    </div>
    <p className="visually-hidden" aria-live="polite">{query.trim() ? `พบ ${shown.length} รายการ` : ''}</p>
    <div className="money-table-wrap is-tall"><table aria-label="รายชื่อผู้รับบริการ">
      <thead><tr><th>วันที่</th><th>เวลา</th><th>HN</th><th>ชื่อ-สกุล</th><th>สิทธิ</th><th>การวินิจฉัยหลัก</th><th>ผู้ให้บริการ</th><th className="money-number">ค่าหัตถการ/บริการ</th><th className="money-number">ค่ายา/เวชภัณฑ์</th><th className="money-number">รวม</th></tr></thead>
      <tbody>{shown.map((v) => <tr key={v.vn}>
        <td className="money-nowrap">{formatBangkokDateOnly(v.date)}</td><td className="money-nowrap">{v.time.slice(0, 5)}</td><td>{v.hn}</td>
        <td>{v.patientName}{v.ipd && <> <span className="ttm-tag">IPD</span></>}{v.afterHours && <> <span className="ttm-tag is-night">นอกเวลา</span></>}</td>
        <td title={`${v.pttype} ${v.pttypeName}`}>{v.rightName}</td><td>{v.diagnosis}</td><td>{v.doctorName}</td>
        <td className="money-number">{ttmBaht(v.procedure)}</td><td className="money-number">{ttmBaht(v.drug)}</td><td className="money-number"><strong>{ttmBaht(v.total)}</strong></td>
      </tr>)}</tbody>
    </table></div>
    <p className="money-note">visit ของแผนก 015 (ovst.main_dep) และยอดเงินจาก opitemrece ของ visit นั้น: ยา/เวชภัณฑ์ = รายการยา ที่เหลือนับเป็นค่าหัตถการ/บริการ</p>
  </section>;
}
