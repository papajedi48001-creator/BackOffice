'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { IpdAdmission, IpdStatus, IpdSummary, TtmPreset } from '@backoffice/core';
import { GroupedBarChart } from '../../../../components/grouped-bar-chart';
import { imcDate } from '../../../../lib/money/imc-views';
import { IPD_GROUPS, IPD_STATUS, IPD_STATUS_ORDER, ipdRate, ipdRw } from '../../../../lib/money/ipd-views';
import { int, money } from '../fdh/fdh-shared';
import { TtmFilter } from '../ttm/ttm-filter';
import { IpdUpload } from './ipd-upload';

export interface IpdDashboardProps { start: string; end: string; presets: readonly TtmPreset[]; periodText: string; canManage: boolean; summary: IpdSummary; updatedAt: string | null; names: 'ok' | 'not-configured' | 'failed' }

type Tab = 'overview' | 'groups' | 'stm' | 'homeward' | 'admissions';
const stamp = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const percent = (part: number, whole: number) => `${whole ? ((part / whole) * 100).toFixed(2) : '0.00'}%`;
const amount = (value: number | null) => (value === null ? '-' : money(value));
const has = (text: string, query: string) => text.toLowerCase().includes(query.trim().toLowerCase());

/**
 * Monitor IPD: ผู้ป่วยใน UC จาก REP e-Claim เทียบ Statement (IPUCS) ตามช่วงวันจำหน่าย, laid out like the Gemini page it replaces:
 * ภาพรวม · แยกกลุ่มกองทุน (REP) · รายงาน STM · Home ward, plus สถานะรายผู้ป่วย. ผู้ดูแล Smart Money also get นำเข้า REP / Statement.
 */
export function IpdDashboard({ start, end, presets, periodText, canManage, summary, updatedAt, names }: IpdDashboardProps) {
  const router = useRouter();
  const empty = summary.admissions.length === 0;
  return <section className="money-ttm money-ipd">
    <TtmFilter key={`filter-${start}|${end}`} path="/money/ipd" start={start} end={end} presets={presets}>
      {canManage && <IpdUpload onDone={() => router.refresh()} />}
    </TtmFilter>
    <header className="ttm-banner">
      <div><h3>Monitor IPD</h3><p>{`ผู้ป่วยใน UC: REP e-Claim เทียบ Statement (IPUCS) ตามวันจำหน่าย · ${updatedAt ? `นำเข้าไฟล์ล่าสุด ${stamp.format(new Date(updatedAt))}` : 'ยังไม่ได้นำเข้า REP / Statement'}`}</p></div>
      <p className="ttm-date">{periodText}</p>
    </header>
    {names === 'failed' && <p className="money-alert" role="status">อ่านชื่อผู้ป่วยจาก HOSxP ไม่สำเร็จ ตารางแสดงเฉพาะ AN</p>}
    {names === 'not-configured' && <p className="money-alert" role="status">ยังไม่ได้ตั้งค่าการเชื่อมต่อ HOSxP ตารางแสดงเฉพาะ AN</p>}
    {empty
      ? <p className="money-empty">ไม่พบข้อมูล REP หรือ Statement ที่จำหน่ายในช่วงวันที่ที่เลือก</p>
      : <IpdBody key={`body-${start}|${end}`} summary={summary} />}
  </section>;
}

function IpdBody({ summary: s }: { summary: IpdSummary }) {
  const [tab, setTab] = useState<Tab>('overview');
  const homeward = s.admissions.filter((row) => row.group === 'homeward');
  const tabs: [Tab, string][] = [['overview', 'ภาพรวม'], ['groups', 'แยกกลุ่มกองทุน (REP)'], ['stm', 'รายงาน STM'], ['homeward', `Home ward (${int(homeward.length)} ราย)`], ['admissions', 'รายผู้ป่วย']];
  return <>
    <div className="nhso-tabs" role="tablist" aria-label="มุมมอง Monitor IPD">
      {tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    <div role="tabpanel">
      {tab === 'overview' && <Overview s={s} />}
      {tab === 'groups' && <Groups s={s} />}
      {tab === 'stm' && <Statement s={s} />}
      {tab === 'homeward' && <Homeward rows={homeward} />}
      {tab === 'admissions' && <Admissions rows={s.admissions} />}
    </div>
  </>;
}

function Overview({ s }: { s: IpdSummary }) {
  const passed = s.rep.cases ? Math.round((s.rep.passed / s.rep.cases) * 100) : 0;
  return <>
    <section className="money-kpis ipd-kpis" aria-label="สรุปภาพรวม">
      <div className="money-kpi"><span>รวมทั้งหมด</span><strong>{int(s.stm.cases + s.rep.cases)} <em>ราย</em></strong><small>STM + e-Claim</small></div>
      <div className="money-kpi is-accent"><span>ชดเชยรวม</span><strong>{money(s.stm.total + s.rep.net)} <em>บาท</em></strong><small>ยอดชดเชยทั้งสิ้น STM + ชดเชยสุทธิ REP</small></div>
    </section>
    <div className="ipd-pair">
      <section className="imc-block" aria-label="รายงาน STM">
        <h4>รายงาน STM</h4>
        <dl className="ipd-figures">
          <div><dt>จำนวนผู้ป่วย</dt><dd>{`${int(s.stm.cases)} ราย`}</dd></div>
          <div><dt>ผลรวม AdjRW2</dt><dd>{ipdRw(s.stm.adjrw2)}</dd></div>
          <div><dt>ยอดชดเชยทั้งสิ้น (ก่อนหักเงินเดือน)</dt><dd>{`${money(s.stm.total)} บาท`}</dd></div>
          <div className="is-strong"><dt>{`ยอดที่รับสุทธิ (หลังหักเงินเดือน สป. ${money(s.stm.salaryDeduct)} บาท)`}</dt><dd>{`${money(s.stm.net)} บาท`}</dd></div>
        </dl>
        <p className="money-note">{`หักเงินเดือนมีเป็นยอดต่อเอกสาร Statement: ${s.stm.docs.map((doc) => (doc.partial ? `${doc.period} ${money(doc.salaryDeduct)} บาท (ในช่วงนี้คิดตามสัดส่วน ${money(doc.applied)} บาท เพราะมีบางรายจำหน่ายนอกช่วง)` : `${doc.period} ${money(doc.salaryDeduct)} บาท`)).join(' · ') || '-'}`}</p>
      </section>
      <section className="imc-block" aria-label="รายงาน e-Claim">
        <h4>{`รายงาน e-Claim · ผ่าน ${passed}%`}</h4>
        <dl className="ipd-figures">
          <div><dt>จำนวนผู้ป่วย</dt><dd>{`${int(s.rep.cases)} ราย`}</dd></div>
          <div><dt>ผลรวม AdjRW2</dt><dd>{ipdRw(s.rep.adjrw2)}</dd></div>
          <div><dt>ยอดเรียกเก็บรวม</dt><dd>{`${money(s.rep.claim)} บาท`}</dd></div>
          <div className="is-strong"><dt>ยอดชดเชยสุทธิ สปสช.</dt><dd>{`${money(s.rep.net)} บาท`}</dd></div>
        </dl>
      </section>
    </div>
  </>;
}

function Groups({ s }: { s: IpdSummary }) {
  const g = s.rep.groups;
  return <>
    <section className="money-kpis ipd-kpis" aria-label="กลุ่มกองทุน">
      {IPD_GROUPS.map((group) => <div key={group.key} className={`money-kpi${group.key === 'homeward' ? ' is-accent' : ''}`}>
        <span>{group.title}</span><strong>{money(g[group.key].net)} <em>บาท</em></strong>
        <small>{`${int(g[group.key].cases)} ราย (${percent(g[group.key].cases, s.rep.cases)}) · เรียกเก็บ ${money(g[group.key].claim)} · AdjRW2 ${ipdRw(g[group.key].adjrw2)} · ${group.rule}`}</small>
      </div>)}
    </section>
    <section className="imc-block" aria-labelledby="ipd-groups-chart">
      <h4 id="ipd-groups-chart">ยอดชดเชยสุทธิแยกตามกลุ่มกองทุน (บาท)</h4>
      <GroupedBarChart ariaLabel="กราฟยอดชดเชยสุทธิแยกตามกลุ่มกองทุน" valueFormat={money} series={[{ name: 'ชดเชยสุทธิ', tone: 0 }, { name: 'เรียกเก็บ', tone: 1 }]}
        groups={IPD_GROUPS.map((group) => ({ label: group.title, values: [g[group.key].net, g[group.key].claim] }))} />
    </section>
    <section className="imc-block">
      <div className="money-table-wrap"><table aria-label="แยกกลุ่มกองทุน"><thead><tr><th>กลุ่มกองทุน</th><th>อัตราจ่าย</th><th className="money-number">จำนวนราย (%)</th><th className="money-number">เรียกเก็บ (บาท)</th><th className="money-number">ผลรวม AdjRW2</th><th className="money-number">ชดเชยสุทธิ (บาท)</th></tr></thead><tbody>
        {IPD_GROUPS.map((group) => <tr key={group.key}><td>{group.title}</td><td>{g[group.key].rates.map(ipdRate).join(', ') || '-'}</td>
          <td className="money-number">{`${int(g[group.key].cases)} (${percent(g[group.key].cases, s.rep.cases)})`}</td><td className="money-number">{money(g[group.key].claim)}</td>
          <td className="money-number">{ipdRw(g[group.key].adjrw2)}</td><td className="money-number">{money(g[group.key].net)}</td></tr>)}
      </tbody><tfoot><tr><th>รวมทั้งหมด</th><th></th><th className="money-number">{`${int(s.rep.cases)} (${percent(s.rep.cases, s.rep.cases)})`}</th><th className="money-number">{money(s.rep.claim)}</th><th className="money-number">{ipdRw(s.rep.adjrw2)}</th><th className="money-number">{money(s.rep.net)}</th></tr></tfoot></table></div>
    </section>
  </>;
}

function Statement({ s }: { s: IpdSummary }) {
  const [query, setQuery] = useState('');
  const rows = s.stm.byRep.filter((row) => has(row.repNo, query));
  const groups = [['inside', 'UC IP วาริชภูมิและต่างอำเภอในจังหวัด'], ['outside', 'UC IP ต่างจังหวัดและสิทธิว่าง']] as const;
  return <>
    <section className="money-kpis ipd-kpis" aria-label="รายงาน STM แยกอัตราจ่าย">
      {groups.map(([key, title]) => { const t = s.stm.byRate[key]; return <div key={key} className="money-kpi">
        <span>{`${title} · อัตราจ่าย ${t.rates.map(ipdRate).join(', ') || '-'}`}</span><strong>{money(t.total)} <em>บาท</em></strong>
        <small>{`${int(t.cases)} ราย (${percent(t.cases, s.stm.cases)}) · เรียกเก็บ ${money(t.claim)} · AdjRW2 ${ipdRw(t.adjrw2)}`}</small>
      </div>; })}
    </section>
    <section className="imc-block" aria-labelledby="ipd-stm-chart">
      <h4 id="ipd-stm-chart">เปรียบเทียบยอดเรียกเก็บ vs ยอดชดเชยรวม แยกตาม REP</h4>
      <GroupedBarChart ariaLabel="กราฟเรียกเก็บเทียบยอดชดเชยราย REP" valueFormat={money} series={[{ name: 'ยอดเรียกเก็บ (บาท)', tone: 1 }, { name: 'ยอดชดเชยรวม (บาท)', tone: 0 }]}
        groups={s.stm.byRep.map((row) => ({ label: row.repNo, values: [row.claim, row.total] }))} />
    </section>
    <section className="imc-block" aria-labelledby="ipd-stm-table">
      <div className="imc-block-head"><h4 id="ipd-stm-table">{`ตารางรายละเอียดครบทั้ง ${int(s.stm.byRep.length)} REP`}</h4>
        <input type="search" className="money-search" aria-label="ค้นหาเลขที่ REP" placeholder="ค้นหาเลขที่ REP…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <div className="money-table-wrap"><table aria-label="รายงาน STM ราย REP"><thead><tr><th className="money-number">ลำดับ</th><th>เลขที่ REP</th><th>งวด STM</th><th className="money-number">จำนวนราย</th><th className="money-number">เรียกเก็บ (บาท)</th><th className="money-number">ยอดชดเชยทั้งสิ้น (บาท)</th></tr></thead><tbody>
        {rows.map((row, index) => <tr key={row.repNo}><td className="money-number">{index + 1}</td><td className="fdh-mono">{row.repNo}</td><td className="fdh-mono">{row.period}</td><td className="money-number">{int(row.cases)}</td><td className="money-number">{money(row.claim)}</td><td className="money-number">{money(row.total)}</td></tr>)}
        {rows.length === 0 && <tr><td colSpan={6} className="imc-none">ไม่พบเลขที่ REP นี้</td></tr>}
      </tbody><tfoot><tr><th colSpan={3}>รวม</th><th className="money-number">{int(rows.reduce((sum, row) => sum + row.cases, 0))}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + row.claim, 0))}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + row.total, 0))}</th></tr></tfoot></table></div>
    </section>
  </>;
}

function Homeward({ rows: all }: { rows: readonly IpdAdmission[] }) {
  const [query, setQuery] = useState('');
  const rows = all.filter((row) => has(`${row.hn} ${row.an} ${row.name}`, query)).sort((a, b) => a.dischargeDate.localeCompare(b.dischargeDate) || a.an.localeCompare(b.an));
  return <section className="imc-block" aria-labelledby="ipd-homeward">
    <div className="imc-block-head"><h4 id="ipd-homeward">{`รายชื่อผู้ป่วยกลุ่ม Home ward ทั้ง ${int(all.length)} ราย`}</h4>
      <input type="search" className="money-search" aria-label="ค้นหา HN, AN หรือชื่อ" placeholder="ค้นหา HN, AN หรือชื่อ…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
    <div className="money-table-wrap"><table aria-label="รายชื่อผู้ป่วย Home ward"><thead><tr><th className="money-number">ลำดับ</th><th>HN</th><th>AN</th><th>ชื่อ-สกุล</th><th>วันรับ</th><th>วันจำหน่าย</th><th className="money-number">เรียกเก็บ (บาท)</th><th className="money-number">AdjRW2</th><th className="money-number">ชดเชยสุทธิ (บาท)</th></tr></thead><tbody>
      {rows.map((row, index) => <tr key={row.an}><td className="money-number">{index + 1}</td><td className="fdh-mono">{row.hn || '-'}</td><td className="fdh-mono">{row.an}</td><td>{row.name || '-'}</td><td>{imcDate(row.admitDate)}</td><td>{imcDate(row.dischargeDate)}</td>
        <td className="money-number">{money(row.claim)}</td><td className="money-number">{ipdRw(row.adjrw2)}</td><td className="money-number">{amount(row.repNet)}</td></tr>)}
      {rows.length === 0 && <tr><td colSpan={9} className="imc-none">ไม่มีผู้ป่วย Home ward ในกลุ่มนี้</td></tr>}
    </tbody><tfoot><tr><th colSpan={6}>{`รวม ${int(rows.length)} ราย`}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + row.claim, 0))}</th><th className="money-number">{ipdRw(rows.reduce((sum, row) => sum + row.adjrw2, 0))}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + (row.repNet ?? 0), 0))}</th></tr></tfoot></table></div>
  </section>;
}

function Admissions({ rows: all }: { rows: readonly IpdAdmission[] }) {
  const [status, setStatus] = useState<'all' | IpdStatus>('all');
  const [query, setQuery] = useState('');
  const counts = new Map(IPD_STATUS_ORDER.map((key) => [key, all.filter((row) => row.status === key).length]));
  const filters: ['all' | IpdStatus, string][] = [['all', `ทั้งหมด (${int(all.length)})`], ...IPD_STATUS_ORDER.map((key): [IpdStatus, string] => [key, `${IPD_STATUS[key].text} (${int(counts.get(key) ?? 0)})`])];
  const rows = all.filter((row) => (status === 'all' || row.status === status) && has(`${row.hn} ${row.an} ${row.name} ${row.repNos.join(' ')} ${row.errors.join(' ')}`, query));
  return <section className="imc-block" aria-labelledby="ipd-admissions">
    <div className="imc-block-head"><h4 id="ipd-admissions">สถานะรายผู้ป่วย</h4>
      <div className="money-segmented" role="group" aria-label="กรองสถานะ">{filters.map(([key, text]) => <button key={key} type="button" className={status === key ? 'is-active' : ''} aria-pressed={status === key} onClick={() => setStatus(key)}>{text}</button>)}</div>
      <input type="search" className="money-search" aria-label="ค้นหาผู้ป่วย" placeholder="ค้นหา HN, AN, ชื่อ, REP หรือ Error…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
    <div className="money-table-wrap"><table aria-label="สถานะรายผู้ป่วย"><thead><tr><th className="money-number">ลำดับ</th><th>วันจำหน่าย</th><th>ชื่อ-สกุล</th><th>AN</th><th>DRG</th><th className="money-number">AdjRW2</th><th className="money-number">เรียกเก็บ</th>
      <th className="money-number">ชดเชย REP</th><th className="money-number">ได้รับ STM</th><th>สถานะ</th><th>Error</th><th>REP No.</th><th>งวด STM</th></tr></thead><tbody>
      {rows.map((row, index) => <tr key={row.an}><td className="money-number">{index + 1}</td><td>{imcDate(row.dischargeDate)}</td>
        <td className="ofc-wrap">{row.name || '-'}{row.hn && <><br /><small className="fdh-muted">{`HN ${row.hn}`}</small></>}</td><td className="fdh-mono">{row.an}</td><td className="fdh-mono">{row.drg}</td>
        <td className="money-number">{ipdRw(row.adjrw2)}</td><td className="money-number">{money(row.claim)}</td><td className="money-number">{amount(row.repNet)}</td><td className="money-number">{amount(row.stmTotal)}</td>
        <td><span className={`imc-tag is-${IPD_STATUS[row.status].tone}`}>{IPD_STATUS[row.status].text}</span></td>
        <td className="fdh-mono">{row.errors.join(', ')}</td><td className="fdh-mono">{row.repNos.join(', ') || '-'}</td><td className="fdh-mono">{row.periods.join(', ') || '-'}</td></tr>)}
      {rows.length === 0 && <tr><td colSpan={13} className="imc-none">ไม่มีผู้ป่วยในกลุ่มนี้</td></tr>}
    </tbody><tfoot><tr><th colSpan={6}>{`รวม ${int(rows.length)} ราย`}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + row.claim, 0))}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + (row.repNet ?? 0), 0))}</th><th className="money-number">{money(rows.reduce((sum, row) => sum + (row.stmTotal ?? 0), 0))}</th><th colSpan={4}></th></tr></tfoot></table></div>
  </section>;
}
