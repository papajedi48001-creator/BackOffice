'use client';

import { useRef, useState, type CSSProperties } from 'react';
import type { IpdDaily as Daily, IpdGroup, IpdOverview as Overview, IpdOverviewRow, IpdOverviewStatus, IpdOverviewTotals } from '@backoffice/core';
import { GroupedBarChart } from '../../../../components/grouped-bar-chart';
import { formatBangkokDate } from '../../../../lib/bangkok-time';
import { IPD_OVERVIEW_GROUPS, IPD_OVERVIEW_STATUS, ipdBaht, ipdMonth, ipdRw, ipdShare } from '../../../../lib/money/ipd-views';
import { int } from '../fdh/fdh-shared';
import { IpdDaily } from './ipd-daily';

type Pick = 'all' | IpdGroup;
const cmi = (t: IpdOverviewTotals) => (t.base ? t.adjrw2 / t.base : 0);
const day = (date: string) => (date ? formatBangkokDate(date) : '-');
const STATUS_ORDER: readonly IpdOverviewStatus[] = ['paid', 'waiting', 'error', 'unsent'];
const STATUS_TONE: Readonly<Record<IpdOverviewStatus, string>> = { paid: 'paid', waiting: 'wait', error: 'error', unsent: 'unsent' };

/**
 * ภาพรวม of Monitor IPD, laid out like the Gemini dashboard: กลุ่มสิทธิ tabs that filter the whole view, the STM total, three
 * group cards, six figures, three charts, the summary table and the AN reconcile list. AN (HOSxP) is the 100% base.
 */
export function IpdOverview({ o, daily, start, end }: { o: Overview; daily: Daily | null; start: string; end: string }) {
  const [pick, setPick] = useState<Pick>('all');
  const [status, setStatus] = useState<'' | IpdOverviewStatus>('');
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLElement>(null);
  const groups = pick === 'all' ? IPD_OVERVIEW_GROUPS : IPD_OVERVIEW_GROUPS.filter((g) => g.key === pick);
  const t = pick === 'all' ? o.total : o.groups[pick];
  const label = pick === 'all' ? 'ทุกสิทธิ' : IPD_OVERVIEW_GROUPS.find((g) => g.key === pick)!.short;
  const range = start === end ? day(start) : `${day(start)} – ${day(end)}`;
  const inPick = o.rows.filter((row) => pick === 'all' || row.group === pick);
  const q = query.trim().toLowerCase();
  const rows = inPick.filter((row) => (!status || row.status === status) && (!q || `${row.an} ${row.hn} ${row.name} ${note(row, o.hosxp === 'ok')}`.toLowerCase().includes(q)));
  const open = (key: IpdGroup) => { setPick(key); listRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); };
  const statusParts = ([['paid', t.stm], ['waiting', t.waiting], ['error', t.error], ['unsent', t.unsent]] as const).filter(([, n]) => n > 0);
  const statusTotal = statusParts.reduce((sum, [, n]) => sum + n, 0);
  let turn = 0;
  const ring = statusParts.map(([key, n]) => { const from = turn; turn += (n / (statusTotal || 1)) * 100; return `var(--ipdo-${STATUS_TONE[key]}) ${from}% ${turn}%`; }).join(', ');
  const months = o.months.map((m) => { const parts = groups.map((g) => m.groups[g.key]); return { label: ipdMonth(m.month), hosxp: parts.reduce((s, p) => s + p.hosxp, 0), paid: parts.reduce((s, p) => s + p.paid, 0) }; });
  const topAn = Math.max(1, ...months.map((m) => m.hosxp));
  const topPaid = Math.max(1, ...months.map((m) => m.paid));

  return <div className="ipdo">
    {o.hosxp !== 'ok' && <p className="money-alert" role="status">{o.hosxp === 'failed' ? 'อ่านข้อมูลผู้ป่วยในจาก HOSxP ไม่สำเร็จ ยอด AN (HOSxP) จึงใช้จำนวน AN ใน REP / Statement แทน' : 'ยังไม่ได้ตั้งค่าการเชื่อมต่อ HOSxP ยอด AN (HOSxP) จึงใช้จำนวน AN ใน REP / Statement แทน'}</p>}
    <div className="ipdo-tabs" role="tablist" aria-label="กลุ่มสิทธิ">
      {([['all', 'ภาพรวมทั้งหมด (3 กลุ่มสิทธิ)'], ...IPD_OVERVIEW_GROUPS.map((g) => [g.key, g.tab])] as [Pick, string][]).map(([key, text]) =>
        <button key={key} type="button" role="tab" aria-selected={pick === key} className={`${pick === key ? 'is-active' : ''} is-${key}`} onClick={() => setPick(key)}>{text}</button>)}
    </div>

    <section className="ipdo-hero" aria-label="ยอดชดเชยรวม">
      <div className="ipdo-hero-main">
        <span className="ipdo-hero-icon" aria-hidden="true">฿</span>
        <div><p><span className="ipdo-tag">{`ยอดชดเชยรวม${label} (STM)`}</span> <small>{`วันจำหน่าย ${range}`}</small></p>
          <strong className="ipdo-hero-amount">{ipdBaht(t.paid)}</strong>
          <span className="ipdo-rate">{`อัตราชดเชยรวม ${ipdShare(t.paid, t.claim, 2)}`}</span></div>
      </div>
      <dl className="ipdo-minis">
        <div><dt>ยอดเรียกเก็บรวม</dt><dd>{ipdBaht(t.claim)}</dd></div>
        <div className="is-warn"><dt>ส่วนต่างรอชดเชย</dt><dd>{ipdBaht(t.claim - t.paid)}</dd></div>
        <div><dt>ผลรวม AdjRW2</dt><dd>{ipdRw(t.adjrw2)}</dd></div>
        <div><dt>CMI เฉลี่ยรวม</dt><dd>{ipdRw(cmi(t))}</dd></div>
      </dl>
    </section>

    <div className="ipdo-groups">
      {IPD_OVERVIEW_GROUPS.map((g) => { const x = o.groups[g.key]; return <button key={g.key} type="button" className={`ipdo-group is-${g.key}${pick !== 'all' && pick !== g.key ? ' is-dim' : ''}`} onClick={() => open(g.key)} aria-label={`${g.title}: ดูรายการ AN`}>
        <span className="ipdo-tag">{g.tag}</span>
        <span className="ipdo-group-title">{g.title}</span>
        <strong>{ipdBaht(x.paid)}</strong>
        <span className="ipdo-row"><span>{`เรียกเก็บ: ${ipdBaht(x.claim)}`}</span><span className="ipdo-chip">{`ชดเชย ${ipdShare(x.paid, x.claim, 2)}`}</span></span>
        <span className="ipdo-row is-rw"><span>ผลรวม AdjRW2:</span><span>{`${ipdRw(x.adjrw2)} (CMI ${ipdRw(cmi(x))})`}</span></span>
        <span className="ipdo-row"><span>{`✓ โอนเงินแล้ว (STM): ${int(x.stm)} / ${int(x.base)} AN`}</span><u>คลิกตรวจข้อมูล</u></span>
      </button>; })}
    </div>

    <section className="ipdo-kpis" aria-label="สรุปการชนข้อมูล">
      <div className="ipdo-kpi"><span>AN (HOSxP)</span><strong>{int(t.base)}</strong><small><span>ยอดตั้งต้น รพ.</span><em>100%</em></small></div>
      <div className="ipdo-kpi is-rep"><span>AN (REP)</span><strong>{int(t.rep)}</strong><small><span>{`ยังไม่ส่ง ${int(t.unsent)} AN`}</span><em>{ipdShare(t.rep, t.base)}</em></small></div>
      <div className="ipdo-kpi is-stm"><span>AN (STM)</span><strong>{int(t.stm)}</strong><small><span>{ipdBaht(t.paid)}</span><em>{ipdShare(t.stm, t.base)}</em></small></div>
      <div className="ipdo-kpi is-c"><span>ติด C / รอแก้</span><strong>{int(t.error)}</strong><small><span>ส่วนต่าง REP-STM</span><em>{ipdShare(t.error, t.rep)}</em></small></div>
      <div className="ipdo-kpi is-paid"><span>ยอดชดเชยรวม (STM)</span><strong>{ipdBaht(t.paid)}</strong><small><span>อัตราชดเชย</span><em>{ipdShare(t.paid, t.claim, 2)}</em></small></div>
      <div className="ipdo-kpi is-rw"><span>ผลรวม AdjRW2</span><strong>{ipdRw(t.adjrw2)}</strong><small><span>CMI เฉลี่ย</span><em>{ipdRw(cmi(t))}</em></small></div>
    </section>

    <IpdDaily d={daily} start={start} end={end} />

    <div className="ipdo-charts">
      <section className="imc-block" aria-labelledby="ipdo-c1"><h4 id="ipdo-c1">เปรียบเทียบยอด AN แยกตามกลุ่มสิทธิ</h4><p className="money-note">จำนวน AN: HOSxP vs REP vs STM</p>
        <GroupedBarChart compact ariaLabel="กราฟจำนวน AN แยกตามกลุ่มสิทธิ" valueFormat={int} series={[{ name: 'HOSxP', tone: 4 }, { name: 'REP', tone: 2 }, { name: 'STM', tone: 0 }]}
          groups={groups.map((g) => ({ label: g.short, values: [o.groups[g.key].base, o.groups[g.key].rep, o.groups[g.key].stm] }))} />
      </section>
      <section className="imc-block" aria-labelledby="ipdo-c2"><h4 id="ipdo-c2">สัดส่วนสถานะการเคลม</h4><p className="money-note">ภาพรวมการติดตาม AN</p>
        <figure className="ipdo-ring" aria-label="สัดส่วนสถานะการเคลม">
          <div className="ipdo-donut" style={{ '--ring': ring || '#e2e8f0 0% 100%' } as CSSProperties}><span><strong>{ipdShare(t.stm, statusTotal)}</strong><small>ได้รับโอนแล้ว</small></span></div>
          <figcaption>{statusParts.map(([key, n]) => <span key={key}><i className={`is-${STATUS_TONE[key]}`} aria-hidden="true" />{`${IPD_OVERVIEW_STATUS[key]} ${int(n)}`}</span>)}</figcaption>
        </figure>
      </section>
      <section className="imc-block" aria-labelledby="ipdo-c3"><h4 id="ipdo-c3">แนวโน้มรายเดือน</h4><p className="money-note">จำนวน AN (HOSxP) และยอดรายรับ STM (บาท)</p>
        {months.length === 0 ? <p className="imc-none">ไม่มีข้อมูล</p> : <figure className="ipdo-trend" aria-label="แนวโน้มรายเดือน">
          <svg viewBox={`0 0 ${months.length * 40} 160`} preserveAspectRatio="none" role="img" aria-label="AN (HOSxP) และรายรับ STM รายเดือน">
            {months.map((m, i) => <rect key={m.label} x={i * 40 + 8} y={150 - (m.hosxp / topAn) * 130} width={24} height={(m.hosxp / topAn) * 130} rx={3} className="ipdo-trend-bar"><title>{`${m.label}: ${int(m.hosxp)} AN · ${ipdBaht(m.paid)}`}</title></rect>)}
            <polyline className="ipdo-trend-line" fill="none" points={months.map((m, i) => `${i * 40 + 20},${150 - (m.paid / topPaid) * 130}`).join(' ')} vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="ipdo-trend-labels" style={{ '--n': months.length } as CSSProperties}>{months.map((m) => <span key={m.label}>{m.label}</span>)}</div>
          <figcaption><span><i className="is-bar" aria-hidden="true" />AN (HOSxP)</span><span><i className="is-line" aria-hidden="true" />รายรับ STM</span></figcaption>
        </figure>}
      </section>
    </div>

    <section className="imc-block" aria-labelledby="ipdo-sum">
      <div className="imc-block-head"><div><h4 id="ipdo-sum">ตารางสรุปภาพรวมการชนข้อมูลแยกตาม 3 กลุ่มสิทธิหลัก</h4><p className="money-note">เปรียบเทียบจำนวน AN (HOSxP / REP / STM), ผลรวม AdjRW2, CMI เฉลี่ย และยอดรายรับจริง</p></div><span className="ipdo-unit">หน่วยเงิน: บาท (THB) | Base Rate ~8,350 บาท/AdjRW2</span></div>
      <div className="money-table-wrap"><table aria-label="สรุปแยกตามกลุ่มสิทธิ"><thead><tr><th>กลุ่มสิทธิการรักษา</th><th className="money-number">AN (HOSxP)</th><th className="money-number">AN (REP)</th><th className="money-number">AN (STM)</th><th className="money-number">ติด C / รอแก้</th><th className="money-number">ผลรวม AdjRW2</th><th className="money-number">CMI เฉลี่ย</th><th className="money-number">ยอดเรียกเก็บ</th><th className="money-number">ยอดชดเชยรวม STM</th><th className="money-number">อัตราชดเชย</th></tr></thead>
        <tbody>{groups.map((g) => <SumRow key={g.key} name={g.short} t={o.groups[g.key]} dot={g.key} />)}</tbody>
        {pick === 'all' && <tfoot><SumRow name="รวมทั้งหมด" t={o.total} /></tfoot>}</table></div>
    </section>

    <section className="imc-block" aria-labelledby="ipdo-list" ref={listRef}>
      <div className="imc-block-head"><div><h4 id="ipdo-list">รายการ AN สำหรับการตรวจสอบและชนข้อมูล (Reconcile List)</h4><p className="money-note">ค้นหาด้วยเลข AN / HN ชื่อ หรือหมายเหตุ และกรองตามสถานะ</p></div>
        <div className="ipdo-tools">
          <input type="search" className="money-search" aria-label="ค้นหา AN, HN, หมายเหตุ" placeholder="ค้นหา AN, HN, หมายเหตุ…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select className="money-search" aria-label="กรองสถานะ" value={status} onChange={(event) => setStatus(event.target.value as '' | IpdOverviewStatus)}>
            <option value="">ทุกสถานะ</option>{STATUS_ORDER.map((key) => <option key={key} value={key}>{IPD_OVERVIEW_STATUS[key]}</option>)}
          </select>
        </div></div>
      <div className="money-table-wrap"><table aria-label="รายการ AN"><thead><tr><th>AN</th><th>HN</th><th>ชื่อ-สกุล</th><th>กลุ่มสิทธิ</th><th>วันที่จำหน่าย</th><th className="money-number">AdjRW2</th><th>HOSxP</th><th>REP</th><th>STM</th><th className="money-number">ยอดโอน STM (บาท)</th><th>สถานะ / หมายเหตุ</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.an}><td className="fdh-mono">{row.an}</td><td className="fdh-mono">{row.hn || '-'}</td><td className="ofc-wrap">{row.name || '-'}</td>
          <td>{IPD_OVERVIEW_GROUPS.find((g) => g.key === row.group)?.short}</td><td>{day(row.dischargeDate)}</td><td className="money-number">{row.adjrw2 ? ipdRw(row.adjrw2) : '-'}</td>
          <td className={row.inHosxp ? 'ipdo-yes' : 'ipdo-no'}>{row.inHosxp ? '✓' : '–'}</td>
          <td className={row.status === 'error' ? 'ipdo-c' : row.inRep ? 'ipdo-yes' : 'ipdo-no'}>{row.status === 'error' ? 'C' : row.inRep ? '✓' : '–'}</td>
          <td className={row.inStm ? 'ipdo-yes' : 'ipdo-no'}>{row.inStm ? '✓' : '–'}</td>
          <td className="money-number">{row.stmTotal === null ? '-' : int(Math.round(row.stmTotal))}</td>
          <td><span className={`ipdo-status is-${STATUS_TONE[row.status]}`}>{note(row, o.hosxp === 'ok')}</span></td></tr>)}
        {rows.length === 0 && <tr><td colSpan={11} className="imc-none">ไม่พบรายการที่ตรงกับการค้นหา</td></tr>}
      </tbody></table></div>
      <p className="ipdo-foot"><span>{`แสดง ${int(rows.length)} จาก ${int(inPick.length)} รายการ`}</span>
        <span><em className="is-rw">{`ผลรวม AdjRW2: ${ipdRw(rows.reduce((s, row) => s + row.adjrw2, 0))}`}</em> <em className="is-stm">{`ยอดชดเชยรวม STM: ${ipdBaht(rows.reduce((s, row) => s + (row.stmTotal ?? 0), 0))}`}</em></span></p>
    </section>
  </div>;
}

function note(row: IpdOverviewRow, checked: boolean) {
  const base = row.status === 'error' ? `ติด ${row.errors.join(', ') || 'C'}` : IPD_OVERVIEW_STATUS[row.status];
  return row.inHosxp || !checked ? base : `${base} · ไม่พบใน HOSxP (UC)`;
}

function SumRow({ name, t, dot }: { name: string; t: IpdOverviewTotals; dot?: IpdGroup }) {
  return <tr><th scope="row">{dot && <i className={`ipdo-dot is-${dot}`} aria-hidden="true" />}{name}</th><td className="money-number">{int(t.base)}</td><td className="money-number">{int(t.rep)}</td><td className="money-number">{int(t.stm)}</td><td className="money-number">{int(t.error)}</td>
    <td className="money-number">{ipdRw(t.adjrw2)}</td><td className="money-number">{ipdRw(cmi(t))}</td><td className="money-number">{int(Math.round(t.claim))}</td><td className="money-number"><strong>{int(Math.round(t.paid))}</strong></td><td className="money-number">{ipdShare(t.paid, t.claim, 2)}</td></tr>;
}
