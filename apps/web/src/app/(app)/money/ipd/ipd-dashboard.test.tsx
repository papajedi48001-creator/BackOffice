import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { summarizeIpd, ttmPresets, type IpdRepLine, type IpdStmLine } from '@backoffice/core';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
import { IpdDashboard, type IpdDashboardProps } from './ipd-dashboard';

// Made-up people only.
const rep = (over: Partial<IpdRepLine>): IpdRepLine => ({ repNo: '690900337', tranId: '1', an: '1', admitDate: '2026-09-01', dischargeDate: '2026-09-05', drg: '03521', adjrw2: 0.5, rate: 5100, claim: 1000, net: 500, error: '', fund: 'IPINRGR', inscl: 'WEL', remark: '', ...over });
const stm = (over: Partial<IpdStmLine>): IpdStmLine => ({ docNo: '11093_IPUCS256810_01', kind: 'normal', repNo: '681000009', tranId: '9', an: '1', admitDate: '2026-09-01', dischargeDate: '2026-09-05', inscl: 'UCS', claim: 1000, adjrw2: 0.5, rate: 8350, salary: 0, paid: 400, total: 400, ...over });
const summary = summarizeIpd(
  [rep({ an: 'A1' }), rep({ an: 'A2', claim: 230, net: 4000, remark: 'HOMEWARD', adjrw2: 2, admitDate: '2026-09-02', dischargeDate: '2026-09-06' }), rep({ an: 'A3', claim: 300, net: 0, rate: 9600, error: 'C438', dischargeDate: '2026-09-09' })],
  [stm({ an: 'A1', total: 450 }), stm({ an: 'B1', repNo: '681000011', claim: 2000, total: 900, rate: 9600, dischargeDate: '2026-09-07' })],
  [{ docNo: '11093_IPUCS256810_01', cases: 2, adjrw2: 1, paid: 1350, salaryDeduct: 350 }],
  new Map([['A2', { hn: '000000002', name: 'นาง สมมุติ สอง' }]])
);
const base: IpdDashboardProps = { start: '2025-10-01', end: '2026-09-30', presets: ttmPresets('2026-12-17'), canManage: false, summary, updatedAt: null, names: 'ok' };

describe('IpdDashboard', () => {
  it('opens on ภาพรวม with the Statement and e-Claim totals', () => {
    render(<IpdDashboard {...base} />);
    expect(screen.getByRole('heading', { name: 'Monitor IPD' })).toBeInTheDocument();
    const stmCard = screen.getByRole('region', { name: 'รายงาน STM' });
    expect(stmCard).toHaveTextContent('2 ราย');
    expect(stmCard).toHaveTextContent('1,350.00');
    expect(stmCard).toHaveTextContent('หักเงินเดือน สป. 350.00');
    expect(stmCard).toHaveTextContent('1,000.00');
    const repCard = screen.getByRole('region', { name: 'รายงาน e-Claim' });
    expect(repCard).toHaveTextContent('3 ราย');
    expect(repCard).toHaveTextContent('1,530.00');
    expect(repCard).toHaveTextContent('4,500.00');
    expect(repCard).toHaveTextContent('ผ่าน 67%');
    expect(screen.queryByRole('button', { name: 'นำเข้า REP / Statement' })).toBeNull();
    const totals = screen.getByRole('region', { name: 'สรุปภาพรวม' });
    expect(totals).toHaveTextContent('4 ราย');
    expect(totals).toHaveTextContent('5,350.00 บาท');
    expect(screen.getByText('1 ต.ค. 2568 – 30 ก.ย. 2569')).toBeInTheDocument();
  });

  it('says when หักเงินเดือน is taken by share because the range holds part of a Statement', () => {
    const part = summarizeIpd([], [stm({ an: 'C1', total: 300 })], [{ docNo: '11093_IPUCS256810_01', cases: 2, adjrw2: 1, paid: 1200, salaryDeduct: 400 }], new Map());
    render(<IpdDashboard {...base} summary={part} />);
    expect(screen.getByRole('region', { name: 'รายงาน STM' })).toHaveTextContent('IPUCS256810_01 400.00 บาท (ในช่วงนี้คิดตามสัดส่วน 100.00 บาท เพราะมีบางรายจำหน่ายนอกช่วง)');
  });

  it('keeps the range links on /money/ipd and shows นำเข้า to managers', () => {
    render(<IpdDashboard {...base} canManage />);
    expect(screen.getByRole('link', { name: 'ปีงบที่แล้ว' }).getAttribute('href')).toBe('/money/ipd?start=2025-10-01&end=2026-09-30');
    expect(screen.getByRole('button', { name: 'นำเข้า REP / Statement' })).toBeInTheDocument();
  });

  it('splits the REP by กลุ่มกองทุน', () => {
    render(<IpdDashboard {...base} />);
    fireEvent.click(screen.getByRole('tab', { name: 'แยกกลุ่มกองทุน (REP)' }));
    const table = screen.getByRole('table', { name: 'แยกกลุ่มกองทุน' });
    expect(within(table).getAllByRole('row').map((row) => row.textContent)).toEqual([
      'กลุ่มกองทุนอัตราจ่ายจำนวนราย (%)เรียกเก็บ (บาท)ผลรวม AdjRW2ชดเชยสุทธิ (บาท)',
      'UC IP วาริชภูมิและต่างอำเภอในจังหวัด5,1001 (33.33%)1,000.000.5000500.00',
      'Home ward5,1001 (33.33%)230.002.00004,000.00',
      'UC IP ต่างจังหวัดและสิทธิว่าง9,6001 (33.33%)300.000.50000.00',
      'รวมทั้งหมด3 (100.00%)1,530.003.00004,500.00'
    ]);
  });

  it('lists the Statement by REP and finds a REP number', () => {
    render(<IpdDashboard {...base} />);
    fireEvent.click(screen.getByRole('tab', { name: 'รายงาน STM' }));
    const table = screen.getByRole('table', { name: 'รายงาน STM ราย REP' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    fireEvent.change(screen.getByRole('searchbox', { name: 'ค้นหาเลขที่ REP' }), { target: { value: '011' } });
    expect(within(table).getAllByRole('row').map((row) => row.textContent)).toEqual([
      'ลำดับเลขที่ REPงวด STMจำนวนรายเรียกเก็บ (บาท)ยอดชดเชยทั้งสิ้น (บาท)',
      '1681000011IPUCS256810_0112,000.00900.00',
      'รวม12,000.00900.00'
    ]);
  });

  it('lists the Home ward admissions with name and dates', () => {
    render(<IpdDashboard {...base} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Home ward (1 ราย)' }));
    const table = screen.getByRole('table', { name: 'รายชื่อผู้ป่วย Home ward' });
    expect(within(table).getAllByRole('row')[1]?.textContent).toBe('1000000002A2นาง สมมุติ สอง2 ก.ย. 25696 ก.ย. 2569230.002.00004,000.00');
  });

  it('filters รายผู้ป่วย by status', () => {
    render(<IpdDashboard {...base} />);
    fireEvent.click(screen.getByRole('tab', { name: 'รายผู้ป่วย' }));
    const table = screen.getByRole('table', { name: 'สถานะรายผู้ป่วย' });
    expect(within(table).getAllByRole('row')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'ติด Error (1)' }));
    expect(within(table).getAllByRole('row').map((row) => row.textContent)).toContain('19 ก.ย. 2569-A3035210.5000300.000.00-ติด ErrorC438690900337-');
  });

  it('says when nothing was discharged in the range and when names could not be read', () => {
    render(<IpdDashboard {...base} summary={summarizeIpd([], [], [], new Map())} />);
    expect(screen.getByText('ไม่พบข้อมูล REP หรือ Statement ที่จำหน่ายในช่วงวันที่ที่เลือก')).toBeInTheDocument();
    render(<IpdDashboard {...base} names="failed" />);
    expect(screen.getByText('อ่านชื่อผู้ป่วยจาก HOSxP ไม่สำเร็จ ตารางแสดงเฉพาะ AN')).toBeInTheDocument();
  });
});
