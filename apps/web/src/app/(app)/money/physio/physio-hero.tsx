'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import type { PhysioSatisfaction, PhysioSummary } from '@backoffice/core';
import { ttmBaht, ttmNum } from '../../../../lib/money/ttm-views';

/** Each card's colour: a chart token (0 = the module colour). */
type Tone = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
const SLICE_TONES: readonly Tone[] = [4, 1, 2, 3, 5];
const toneVar = (tone: Tone) => (tone === 0 ? 'var(--accent)' : `var(--chart-${tone})`);
const WAITING = 'ยังไม่มีข้อมูลใน HOSxP';

const reducedMotion = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts up from 0 on mount. Server and first client render both print the final value (no hydration mismatch); the
 * layout effect then drops it to 0 before paint and counts up, unless motion is reduced.
 */
function CountUp({ value, format = ttmNum }: { value: number; format?: (value: number) => string }) {
  const [shown, setShown] = useState(value);
  useLayoutEffect(() => {
    if (reducedMotion()) { setShown(value); return; }
    setShown(0);
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / 1200);
      setShown(progress < 1 ? value * (1 - (1 - progress) ** 3) : value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const whole = Number.isInteger(value);
  return <>{format(shown === value ? value : whole ? Math.round(shown) : Math.round(shown * 10) / 10)}</>;
}

/** True one frame after mount, so bars and needles move from 0 to their value. */
function useArrived(): boolean {
  const [arrived, setArrived] = useState(false);
  useEffect(() => { const frame = requestAnimationFrame(() => setArrived(true)); return () => cancelAnimationFrame(frame); }, []);
  return arrived;
}

function Card({ icon, title, sub, tone, waiting, children }: { icon: string; title: string; sub?: string; tone: Tone; waiting?: boolean; children: React.ReactNode }) {
  return <section className="physio-card" style={{ '--card-tone': toneVar(tone) } as React.CSSProperties} aria-label={title}>
    <h4><span className="physio-badge" aria-hidden="true">{icon}</span><span className="physio-title">{title}{sub && <> <small>({sub})</small></>}</span>{waiting && <span className="physio-tag">{WAITING}</span>}</h4>
    {children}
  </section>;
}

function Waiting({ text }: { text: string }) {
  return <div className="physio-waiting"><strong>รอข้อมูล</strong><span>{text}</span></div>;
}

const arc = (r: number, inner: number, from: number, to: number) => {
  const large = to - from > Math.PI ? 1 : 0;
  const at = (radius: number, angle: number) => `${(radius * Math.cos(angle)).toFixed(2)},${(radius * Math.sin(angle)).toFixed(2)}`;
  if (to - from >= Math.PI * 2 - 1e-6) return inner ? `M${r},0A${r},${r} 0 1 1 ${-r},0A${r},${r} 0 1 1 ${r},0ZM${inner},0A${inner},${inner} 0 1 0 ${-inner},0A${inner},${inner} 0 1 0 ${inner},0Z` : `M${r},0A${r},${r} 0 1 1 ${-r},0A${r},${r} 0 1 1 ${r},0Z`;
  return inner
    ? `M${at(r, from)}A${r},${r} 0 ${large} 1 ${at(r, to)}L${at(inner, to)}A${inner},${inner} 0 ${large} 0 ${at(inner, from)}Z`
    : `M0,0L${at(r, from)}A${r},${r} 0 ${large} 1 ${at(r, to)}Z`;
};

type Slice = { key: string; label: string; value: number; title: string };

/** Pie or donut that sweeps in; a legend row dims the other slices when clicked. */
function Pie({ slices, hole, label, center, legendLabel }: { slices: readonly Slice[]; hole: number; label: string; center?: string; legendLabel: (slice: Slice, percent: number) => React.ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  const r = 70; const inner = r * hole;
  let angle = -Math.PI / 2;
  const paths = slices.map((slice, index) => {
    const from = angle; angle += (slice.value / total) * Math.PI * 2;
    const mid = (from + angle) / 2; const labelR = hole ? (r + inner) / 2 : r * 0.62; const percent = Math.round((slice.value / total) * 100);
    return { slice, index, d: arc(r, inner, from, angle), percent, x: labelR * Math.cos(mid), y: labelR * Math.sin(mid) + 4, big: angle - from > 0.45 };
  });
  return <div className="physio-pie">
    <svg viewBox="-76 -76 152 152" role="img" aria-label={label}>
      <g className="physio-sweep" aria-hidden="true">{paths.map(({ slice, index, d }) => <path key={slice.key} d={d} style={{ fill: toneVar(SLICE_TONES[index % SLICE_TONES.length]!) }} className={picked && picked !== slice.key ? 'is-dim' : undefined} onClick={() => setPicked((current) => (current === slice.key ? null : slice.key))}><title>{slice.title}</title></path>)}</g>
      {!hole && paths.filter((p) => p.big).map((p) => <text key={p.slice.key} className="physio-pie-label" x={p.x} y={p.y} textAnchor="middle">{p.percent}%</text>)}
      {center && <text className="physio-pie-center" x="0" y="6" textAnchor="middle">{center}</text>}
    </svg>
    <ul className="physio-legend">{paths.map(({ slice, index, percent }) => <li key={slice.key} className={picked && picked !== slice.key ? 'is-dim' : undefined}>
      <button type="button" aria-pressed={picked === slice.key} title={slice.title} onClick={() => setPicked((current) => (current === slice.key ? null : slice.key))}>
        <span className="physio-swatch" style={{ background: toneVar(SLICE_TONES[index % SLICE_TONES.length]!) }} aria-hidden="true" />{legendLabel(slice, percent)}
      </button>
    </li>)}</ul>
  </div>;
}

function Gauge({ name, percent, level, visits, arrived }: { name: string; percent: number; level: string; visits: number; arrived: boolean }) {
  const tones: Tone[] = [4, 2, 7, 1, 5];
  const band = Math.PI / tones.length;
  return <div className="physio-gauge" title={`${name}: ใช้ใน ${ttmNum(visits)} visit (${percent}%)`}>
    <svg viewBox="-60 -58 120 66" aria-hidden="true">
      {tones.map((tone, index) => <path key={index} d={arc(52, 34, Math.PI + index * band + 0.02, Math.PI + (index + 1) * band - 0.02)} style={{ fill: toneVar(tone) }} />)}
      <g className="physio-needle" style={{ transform: `rotate(${arrived ? (percent / 100) * 180 : 0}deg)` }}><line x1="0" y1="0" x2="-46" y2="0" /></g>
      <circle r="6" className="physio-needle-hub" />
    </svg>
    <b>{name}</b><span><CountUp value={percent} />% {level}</span>
  </div>;
}

/** The dashboard above the report (แบบ A2): the example image's ten cards, animated in, with รอข้อมูล where HOSxP has no data. */
export function PhysioHero({ summary: s, satisfaction = null }: { summary: PhysioSummary; satisfaction?: PhysioSatisfaction | null }) {
  const arrived = useArrived();
  const visits = s.visits || 1;
  const opdPercent = Math.round((s.opdVisits / visits) * 100);
  const staffMax = Math.max(...s.workload.staff.map((row) => row.perDay), 0.0001);
  const payers = s.payers.length > 4 ? [...s.payers.slice(0, 3), { key: 'rest', name: 'อื่น ๆ', patients: s.payers.slice(3).reduce((sum, row) => sum + row.patients, 0), amount: s.payers.slice(3).reduce((sum, row) => sum + row.amount, 0) }] : s.payers;
  return <div className="physio-hero" aria-label="dashboard กายภาพบำบัด" role="region">
    <div className="physio-row is-four">
      <Card icon="👥" title="ปริมาณผู้รับบริการรวม" sub="Visits" tone={0}>
        <div className="physio-kpi">
          <strong><CountUp value={s.visits} />{s.change !== null && <em className={s.change >= 0 ? 'is-up' : 'is-down'}>{s.change >= 0 ? '▲' : '▼'} {ttmNum(Math.abs(s.change))}% เทียบช่วงก่อน</em>}</strong>
          <p>OPD {opdPercent}% | IPD {100 - opdPercent}%<br />เคสใหม่ <CountUp value={s.newPatients} /> | เคสเก่า <CountUp value={s.oldPatients} /> <small>(คน)</small></p>
          <span className="physio-icon" aria-hidden="true">👨‍👩‍👧</span>
        </div>
      </Card>
      <Card icon="⏱️" title="เวลารอคอยเฉลี่ย" sub="Avg Wait Time" tone={4} waiting>
        <div className="physio-kpi"><strong className="is-waiting">รอข้อมูล</strong><p>เป้าหมาย: &lt; 20 นาที<br />Time to Treatment</p><span className="physio-icon" aria-hidden="true">⏰</span></div>
      </Card>
      <Card icon="🚫" title="อัตราผู้ป่วยขาดนัด" sub="No-Show Rate" tone={5}>
        <div className="physio-kpi">
          {s.noShow
            ? <><strong><CountUp value={s.noShow.rate} />%</strong><p>เป้าหมาย: &lt; 5%<br />ขาดนัด {ttmNum(s.noShow.missed)} จาก {ttmNum(s.noShow.total)} นัด (ถึงเมื่อวาน)</p></>
            : <><strong className="is-waiting">รอข้อมูล</strong><p>เป้าหมาย: &lt; 5%<br />ยังไม่พบนัดหมายของแผนกที่ผ่านมาในช่วงนี้</p></>}
          <span className="physio-icon" aria-hidden="true">🗓️</span>
        </div>
      </Card>
      <Card icon="⭐" title="ความพึงพอใจเฉลี่ย" sub="Satisfaction" tone={1}>
        <div className="physio-kpi">
          {satisfaction && satisfaction.responses > 0
            ? <><strong>{satisfaction.average.toFixed(2)}<small>/ 5</small></strong><p>คิดเป็น {satisfaction.percent}% · จาก {ttmNum(satisfaction.responses)} แบบประเมิน<br />แบบประเมินความพึงพอใจ (Google Form)</p></>
            : <><strong className="is-waiting">รอข้อมูล</strong><p>{satisfaction ? 'ยังไม่มีแบบประเมินในช่วงนี้' : 'อ่าน Google Sheet ไม่ได้'}<br />แบบประเมินความพึงพอใจ (Google Form)</p></>}
          <span className="physio-icon" aria-hidden="true">😊</span>
        </div>
      </Card>
    </div>
    <div className="physio-row">
      <Card icon="📊" title="กลุ่มโรค 5 อันดับแรก" sub="Top 5 Diagnoses ICD-10" tone={3}>
        {s.topDiagnoses.length === 0 ? <Waiting text="ยังไม่มีการวินิจฉัยหลักในช่วงนี้" /> : <Pie hole={0} label="กลุ่มโรค 5 อันดับแรก"
          slices={s.topDiagnoses.map((row) => ({ key: row.code, label: row.name, value: row.patients, title: `${row.code} ${row.name}: ${ttmNum(row.patients)} คน` }))}
          legendLabel={(slice, percent) => <>{s.topDiagnoses.findIndex((row) => row.code === slice.key) + 1}. <span>{slice.label || slice.key} ({slice.key})</span><b>{percent}%</b></>} />}
        {s.topDiagnoses.length > 0 && <p className="physio-foot">% ของผู้ป่วยใน 5 กลุ่มนี้ (คน)</p>}
      </Card>
      <Card icon="📈" title="ผลสัมฤทธิ์การรักษา" sub="Outcomes" tone={2} waiting>
        <Waiting text="จำหน่าย/บรรลุเป้าหมาย · ทรงตัว/รักษาต่อเนื่อง · ส่งต่อ/ปรึกษาแพทย์เพิ่ม" />
      </Card>
      <Card icon="👨‍⚕️" title="ภาระงานนักกายภาพบำบัด" sub="PT Workload" tone={4}>
        <p className="physio-center">เฉลี่ย <b><CountUp value={s.workload.perPersonPerDay} /></b> เคส / วัน / คน</p>
        <ul className="physio-bars" aria-label="ภาระงานรายคน (เคสต่อวัน)">{s.workload.staff.slice(0, 6).map((row) => <li key={row.name} title={`${row.name}: ${ttmNum(row.visits)} visit ใน ${ttmNum(row.days)} วัน · Manual Therapy ${ttmNum(row.manualPerDay)} · Modality ${ttmNum(row.modalityPerDay)} เคส/วัน`}>
          <span>{row.name}</span>
          <span className="physio-track"><i className="is-manual" style={{ width: arrived ? `${(row.manualPerDay / staffMax) * 100}%` : 0 }} /><i className="is-modality" style={{ width: arrived ? `${(row.modalityPerDay / staffMax) * 100}%` : 0 }} /></span>
          <span className="money-number">{ttmNum(row.perDay)}/วัน</span>
        </li>)}</ul>
        <p className="physio-foot"><span aria-hidden="true">💪</span> สัดส่วน Manual Therapy: {ttmNum(s.workload.manualShare)}% | <span aria-hidden="true">🩹</span> สัดส่วน Modality: {ttmNum(s.workload.modalityShare)}%</p>
      </Card>
    </div>
    <div className="physio-row">
      <Card icon="🛠️" title="การใช้ทรัพยากรเครื่องมือ" sub="Equipment Use" tone={3}>
        <div className="physio-gauges">{s.equipment.map((row) => <Gauge key={row.key} name={row.name} percent={row.percent} level={row.level} visits={row.visits} arrived={arrived} />)}</div>
        <p className="physio-foot">% ของ visit ที่ใช้เครื่องนั้น</p>
      </Card>
      <Card icon="💰" title="สัดส่วนสิทธิการรักษา / รายได้" sub="Payer Mix" tone={6}>
        <Pie hole={0.58} label="สัดส่วนสิทธิการรักษา" center={`${ttmNum(s.patients)} คน`}
          slices={payers.map((row) => ({ key: row.key, label: row.name, value: row.patients, title: `${row.name}: ${ttmNum(row.patients)} คน · ${ttmBaht(row.amount)} บาท` }))}
          legendLabel={(slice, percent) => <><span>{slice.label}</span><b>{percent}%</b></>} />
      </Card>
      <Card icon="📚" title="Patient Education" tone={5} waiting>
        <Waiting text="รับ Home Program · ประเมินความร่วมมือ" />
      </Card>
    </div>
  </div>;
}
