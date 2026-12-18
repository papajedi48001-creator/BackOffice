import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { summarizePhysio, ttmPresets, type PhysioItem, type PhysioVisit } from '@backoffice/core';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { PhysioDashboard, type PhysioDashboardProps } from './physio-dashboard';

// Made-up rows only.
const visit = (vn: string, hn: string, o: Partial<PhysioVisit> = {}): PhysioVisit => ({ vn, hn, date: '2026-12-01', time: '09:00:00', an: '', pttype: '89', pttypeName: 'UC', hipdata: 'UCS', doctorName: 'นักกายภาพ ก', patientName: `ผู้ป่วยสมมติ ${hn}`, pdx: 'M545', pdxName: 'Low back pain', pdxGroup: 'M54', pdxGroupName: 'Dorsalgia', ...o });
const item = (vn: string, o: Partial<PhysioItem> = {}): PhysioItem => ({ vn, icode: 'P1', income: '12', incomeName: '', itemName: 'Ultrasound', isDrug: false, qty: 1, amount: 150, ...o });
const rules = { rightMap: {}, afterHoursFrom: '16:00' };
const summary = summarizePhysio({
  visits: [visit('v1', 'h1'), visit('v2', 'h2', { an: '6900', time: '16:40:00', pttype: '10', pttypeName: 'ข้าราชการ', hipdata: 'OFC' }), visit('v3', 'h3', { date: '2026-12-02', doctorName: 'นักกายภาพ ข' })],
  items: [item('v1'), item('v1', { icode: 'D1', itemName: 'Ibuprofen', isDrug: true, amount: 30 }), item('v2', { amount: 200 }), item('v3', { icode: 'P2', itemName: 'Exercise', amount: 100 })],
  returningHns: [], previousVisits: 0, appointments: null
}, rules);
const base: PhysioDashboardProps = { start: '2026-12-01', end: '2026-12-02', presets: ttmPresets('2026-12-17'), afterFrom: '16:00', showConnectionLink: false, outcome: { kind: 'data', summary }, satisfaction: { responses: 3, average: 4.5, percent: 90 } };

describe('PhysioDashboard', () => {
  it('puts the dashboard right under the date card, then the banner', () => {
    render(<PhysioDashboard {...base} />);
    const form = screen.getByRole('form', { name: 'ช่วงวันที่' });
    const hero = screen.getByRole('region', { name: 'dashboard กายภาพบำบัด' });
    const banner = screen.getByRole('heading', { name: 'สรุปผลการดำเนินงาน' });
    expect(form.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hero.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('งานกายภาพบำบัด (แผนก 015) · โรงพยาบาลวาริชภูมิ')).toBeInTheDocument();
    expect(screen.getByText('1 ธ.ค. 2569 – 2 ธ.ค. 2569')).toBeInTheDocument();
  });

  it('shows the report by สิทธิ with the top rows and the grand total', () => {
    render(<PhysioDashboard {...base} />);
    const rows = within(screen.getByRole('table', { name: 'สรุปตามสิทธิการรักษา' })).getAllByRole('row').map((row) => row.textContent);
    expect(rows).toContain('ผู้รับบริการทั้งหมด3 คน45030480');
    expect(rows).toContain('บริการผู้ป่วยใน (IPD)1 คน2000200');
    expect(rows).toContain('บริการนอกเวลา (หลัง 16:00 น.)1 คน2000200');
    expect(rows).toContain('สิทธิข้าราชการ12000200');
    expect(rows).toContain('บัตรทอง (UC)225030280');
    expect(rows.some((row) => row?.startsWith('สิทธิอื่น ๆ'))).toBe(false);
    expect(rows).toContain('รวมทั้งสิ้น345030480');
  });

  it('switches the period table and lists therapists, items and visits with search', () => {
    render(<PhysioDashboard {...base} />);
    expect(screen.getByRole('table', { name: 'สรุปรายวัน' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'รายปีงบ' }));
    expect(within(screen.getByRole('table', { name: 'สรุปรายปีงบ' })).getByText('ปีงบ 2570')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'ผู้ให้บริการ' })).getAllByRole('row')).toHaveLength(3);
    expect(within(screen.getByRole('table', { name: 'รายการค่าบริการ' })).getAllByRole('row')[1]!.textContent).toBe('P1UltrasoundModality22350');
    expect(screen.getByRole('table', { name: 'ผู้ให้บริการ' }).closest('.physio-split')).not.toBeNull();
    expect(screen.getByRole('region', { name: 'ความพึงพอใจเฉลี่ย' })).toHaveTextContent('จาก 3 แบบประเมิน');
    const list = screen.getByRole('table', { name: 'รายชื่อผู้รับบริการ' });
    expect(within(list).getAllByRole('row')).toHaveLength(4);
    expect(within(list).getByText('IPD')).toBeInTheDocument();
    expect(within(list).getByText('นอกเวลา')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('ค้นหาผู้รับบริการ'), { target: { value: 'นักกายภาพ ข' } });
    expect(within(list).getAllByRole('row')).toHaveLength(2);
  });

  it('says so when there is no visit, and explains a missing or failing HOSxP connection', () => {
    const { unmount } = render(<PhysioDashboard {...base} outcome={{ kind: 'data', summary: summarizePhysio({ visits: [], items: [], returningHns: [], previousVisits: 0, appointments: null }, rules) }} />);
    expect(screen.getByText('ไม่พบผู้รับบริการกายภาพบำบัด (แผนก 015) ในช่วงวันที่ที่เลือก')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'dashboard กายภาพบำบัด' })).toBeNull();
    unmount();
    const second = render(<PhysioDashboard {...base} showConnectionLink outcome={{ kind: 'error', code: 'NOT_CONFIGURED' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้ตั้งค่าการเชื่อมต่อ HOSxP · ตั้งค่าการเชื่อมต่อ');
    second.unmount();
    render(<PhysioDashboard {...base} outcome={{ kind: 'error', code: 'HOSXP_FAILED' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('ดึงข้อมูลจาก HOSxP ไม่สำเร็จ');
  });
});
