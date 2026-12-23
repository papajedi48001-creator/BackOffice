import type { CSSProperties } from 'react';
import type { IpdDaily as Daily } from '@backoffice/core';
import { formatBangkokDate } from '../../../../lib/bangkok-time';
import { ipdShare } from '../../../../lib/money/ipd-views';
import { int } from '../fdh/fdh-shared';

/** Chart summary ≥ 85% ดีมาก, 70–84% ปานกลาง, below that เร่งรัด. */
export function ipdChartGrade(done: number, total: number): { text: string; tone: 'good' | 'fair' | 'poor' } {
  const share = total ? (done / total) * 100 : 100;
  return share >= 85 ? { text: 'ดีมาก', tone: 'good' } : share >= 70 ? { text: 'ปานกลาง', tone: 'fair' } : { text: 'เร่งรัด', tone: 'poor' };
}

/**
 * ภาพรวมผู้ป่วยในประจำวัน: today's admissions and discharges, patients still in against the beds, and doctors' chart summaries,
 * then chart summaries by ward for the discharges of the chosen range. Always today, whatever group tab is open.
 */
export function IpdDaily({ d, start, end }: { d: Daily | null; start: string; end: string }) {
  if (!d) return <section className="imc-block ipdd" aria-label="ภาพรวมผู้ป่วยในประจำวัน"><h4>ภาพรวมผู้ป่วยในประจำวัน (Daily IPD Overview)</h4><p className="money-note">อ่านข้อมูลประจำวันจาก HOSxP ไม่สำเร็จ</p></section>;
  const occupancy = d.active.beds ? (d.active.inBeds / d.active.beds) * 100 : 0;
  const range = start === end ? formatBangkokDate(start) : `${formatBangkokDate(start)} – ${formatBangkokDate(end)}`;
  return <section className="imc-block ipdd" aria-label="ภาพรวมผู้ป่วยในประจำวัน">
    <div className="imc-block-head"><div><h4>ภาพรวมผู้ป่วยในประจำวัน (Daily IPD Overview)</h4><p className="money-note">{`ข้อมูล ณ วันที่ ${formatBangkokDate(d.today)} จาก HOSxP: การรับ/จำหน่าย และสถานะการสรุปชาร์ต`}</p></div><span className="ipdd-live">ข้อมูลประจำวันจาก HOSxP</span></div>
    <div className="ipdd-cards">
      <div className="ipdd-card is-admit"><h5>Admit ภายในวัน</h5><strong>{int(d.admit.total)}<small>ราย</small></strong>
        <ul><li><span><i className="is-inside" />ในจังหวัด</span><b>{`${int(d.admit.inside)} ราย`}</b></li><li><span><i className="is-outside" />ต่างจังหวัด/ว่าง</span><b>{`${int(d.admit.outside)} ราย`}</b></li><li><span><i className="is-homeward" />Home ward</span><b>{`${int(d.admit.homeward)} ราย`}</b></li></ul></div>
      <div className="ipdd-card is-discharge"><h5>จำหน่ายวันนี้ (Discharge)</h5><strong>{int(d.discharge.total)}<small>ราย</small></strong>
        <ul><li><span><i className="is-inside" />กลับบ้านปกติ</span><b>{`${int(d.discharge.normal)} ราย`}</b></li><li><span><i className="is-refer" />ส่งต่อ Refer</span><b>{`${int(d.discharge.refer)} ราย`}</b></li><li><span><i className="is-homeward" />Home ward</span><b>{`${int(d.discharge.homeward)} ราย`}</b></li></ul></div>
      <div className="ipdd-card is-active"><h5>ผู้ป่วยคงพยาบาล (Active IPD)</h5><strong>{int(d.active.total)}<small>ราย</small></strong>
        <ul><li><span>{`อัตราครองเตียง (${int(d.active.beds)} เตียง)`}</span><b>{`${occupancy.toFixed(1)}%`}</b></li></ul>
        <span className="ipdd-bar" aria-hidden="true"><span style={{ '--w': `${Math.min(100, occupancy)}%` } as CSSProperties} /></span>
        <p className="ipdd-sub"><span>{`เตียงว่างพร้อมรับ: ${int(d.active.free)} เตียง`}</span>{occupancy >= 90 && <b>เฝ้าระวังเตียงเต็ม</b>}</p></div>
      <div className="ipdd-card is-chart"><h5>การสรุปชาร์ตของแพทย์</h5><strong>{ipdShare(d.chart.done, d.chart.total)}<small>ความสมบูรณ์วันนี้</small></strong>
        <span className="ipdd-bar is-split" aria-hidden="true"><span style={{ '--w': d.chart.total ? `${(d.chart.done / d.chart.total) * 100}%` : '0%' } as CSSProperties} /></span>
        <ul className="is-plain"><li><span><i className="is-inside" />สรุปแล้ว (Completed)</span><b>{`${int(d.chart.done)} ราย (${ipdShare(d.chart.done, d.chart.total)})`}</b></li><li><span><i className="is-refer" />รอสรุป (Pending)</span><b>{`${int(d.chart.pending)} ราย (${ipdShare(d.chart.pending, d.chart.total)})`}</b></li></ul>
        <p className="ipdd-over"><span>เกินกำหนด (&gt;14 วัน)</span><b>{`${int(d.chart.overdue)} ราย (สะสม)`}</b></p></div>
    </div>
    <div className="imc-block-head ipdd-head"><div><h4>ติดตามการสรุปชาร์ตของแพทย์ (Discharge Summary Tracking) รายหอผู้ป่วย/แผนก</h4><p className="money-note">{`ชาร์ตของผู้ป่วยที่จำหน่าย ${range}`}</p></div>
      <p className="ipdd-legend"><span className="is-good">≥ 85% ดีมาก</span><span className="is-fair">70–84% ปานกลาง</span><span className="is-poor">&lt; 70% เร่งรัด</span></p></div>
    <div className="money-table-wrap"><table aria-label="การสรุปชาร์ตรายหอผู้ป่วย"><thead><tr><th>หอผู้ป่วย / แผนก</th><th className="money-number">ชาร์ตทั้งหมด</th><th className="money-number">สรุปแล้ว</th><th className="money-number">ค้างสรุป (≤14 วัน)</th><th className="money-number">เกินกำหนด (&gt;14 วัน)</th><th className="money-number">ร้อยละความสมบูรณ์</th><th>สถานะ</th></tr></thead><tbody>
      {d.wards.map((w) => { const g = ipdChartGrade(w.done, w.total); return <tr key={w.ward}><td>{w.name}</td><td className="money-number">{int(w.total)}</td><td className="money-number ipdd-done">{int(w.done)}</td><td className="money-number ipdd-pending">{int(w.pending)}</td><td className="money-number ipdd-late">{int(w.overdue)}</td>
        <td className="money-number">{ipdShare(w.done, w.total)}</td><td><span className={`ipdd-grade is-${g.tone}`}>{g.text}</span></td></tr>; })}
      {d.wards.length === 0 && <tr><td colSpan={7} className="imc-none">ไม่มีผู้ป่วยจำหน่ายในช่วงนี้</td></tr>}
    </tbody></table></div>
  </section>;
}
