import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ipdDaily, ipdOverview, summarizeIpd, ttmPresets, type IpdRepLine, type IpdStmLine } from '@backoffice/core';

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
const hosxp = [
  { an: 'A1', hn: '000000001', name: 'นาย สมมุติ หนึ่ง', dischargeDate: '2026-09-05', province: '47' },
  { an: 'A2', hn: '000000002', name: 'นาง สมมุติ สอง', dischargeDate: '2026-09-06', province: '47' },
  { an: 'A3', hn: '000000003', name: 'นาย สมมุติ สาม', dischargeDate: '2026-09-09', province: '40' },
  { an: 'U1', hn: '000000009', name: 'นาง ยังไม่ส่ง', dischargeDate: '2026-09-20', province: '47' }
];
const overview = ipdOverview(summary.admissions, hosxp, 'ok');
const base: IpdDashboardProps = { start: '2025-10-01', end: '2026-09-30', presets: ttmPresets('2026-12-17'), canManage: false, summary, overview, updatedAt: null, names: 'ok' };

describe('IpdDashboard', () => {
  it('opens on ภาพรวม laid out like the Gemini page with AN (HOSxP) as the base', () => {
    render(<IpdDashboard {...base} />);
    expect(screen.getByRole('heading', { name: 'Monitor IPD' })).toBeInTheDocument();
    expect(screen.queryByText(/แดชบอร์ดติดตามการเบิกจ่ายผู้ป่วยใน/)).toBeNull();
    expect(screen.getByRole('tab', { name: 'ภาพรวมทั้งหมด (3 กลุ่มสิทธิ)' })).toHaveAttribute('aria-selected', 'true');
    const hero = screen.getByRole('region', { name: 'ยอดชดเชยรวม' });
    expect(hero).toHaveTextContent('ยอดชดเชยรวมทุกสิทธิ (STM)');
    expect(hero).toHaveTextContent('฿1,350');
    expect(hero).toHaveTextContent('ยอดเรียกเก็บรวม฿3,530');
    expect(hero).toHaveTextContent('ส่วนต่างรอชดเชย฿2,180');
    const kpis = screen.getByRole('region', { name: 'สรุปการชนข้อมูล' });
    expect(kpis).toHaveTextContent('AN (HOSxP)4ยอดตั้งต้น รพ.100%');
    expect(kpis).toHaveTextContent('AN (REP)3ยังไม่ส่ง 1 AN75.0%');
    expect(kpis).toHaveTextContent('AN (STM)2฿1,35050.0%');
    expect(kpis).toHaveTextContent('ติด C / รอแก้1ส่วนต่าง REP-STM33.3%');
    expect(screen.getByRole('table', { name: 'สรุปแยกตามกลุ่มสิทธิ' }).querySelector('tfoot')?.textContent).toBe('รวมทั้งหมด43213.50000.87503,5301,35038.24%');
    expect(screen.queryByRole('button', { name: 'นำเข้า REP / Statement' })).toBeNull();
    expect(screen.getByText('1 ต.ค. 2568 – 30 ก.ย. 2569')).toBeInTheDocument();
  });

  it('filters the whole ภาพรวม by กลุ่มสิทธิ from the tabs and the group cards', () => {
    render(<IpdDashboard {...base} />);
    fireEvent.click(screen.getByRole('tab', { name: '2. UC IP ต่างจังหวัดและสิทธิว่าง' }));
    expect(screen.getByRole('region', { name: 'ยอดชดเชยรวม' })).toHaveTextContent('ยอดชดเชยรวมUC IP ต่างจังหวัด/สิทธิว่าง (STM)');
    const list = screen.getByRole('table', { name: 'รายการ AN' });
    expect(within(list).getAllByRole('row').slice(1).map((row) => (row as HTMLTableRowElement).cells[0]?.textContent)).toEqual(['A3', 'B1']);
    fireEvent.click(screen.getByRole('button', { name: 'ยอดรายรับ Home ward (ดูแลผู้ป่วยในที่บ้าน): ดูรายการ AN' }));
    expect(within(list).getAllByRole('row').slice(1).map((row) => (row as HTMLTableRowElement).cells[0]?.textContent)).toEqual(['A2']);
  });

  it('finds an AN by HN or หมายเหตุ and filters it by status', () => {
    render(<IpdDashboard {...base} />);
    const list = screen.getByRole('table', { name: 'รายการ AN' });
    expect(within(list).getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual([
      'U1000000009นาง ยังไม่ส่งUC IP ในจังหวัด20 ก.ย. 2569-✓––-ยังไม่ส่ง REP',
      'A3000000003นาย สมมุติ สามUC IP ต่างจังหวัด/สิทธิว่าง9 ก.ย. 25690.5000✓C–-ติด C438',
      'B1--UC IP ต่างจังหวัด/สิทธิว่าง7 ก.ย. 25690.5000––✓900ได้รับโอนแล้ว · ไม่พบใน HOSxP (UC)',
      'A2000000002นาง สมมุติ สองHome ward6 ก.ย. 25692.0000✓✓–-ส่ง REP แล้ว รอ STM',
      'A1000000001นาย สมมุติ หนึ่งUC IP ในจังหวัด5 ก.ย. 25690.5000✓✓✓450ได้รับโอนแล้ว'
    ]);
    fireEvent.change(screen.getByRole('searchbox', { name: 'ค้นหา AN, HN, หมายเหตุ' }), { target: { value: 'C438' } });
    expect(within(list).getAllByRole('row').slice(1).map((row) => (row as HTMLTableRowElement).cells[0]?.textContent)).toEqual(['A3']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'ค้นหา AN, HN, หมายเหตุ' }), { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'กรองสถานะ' }), { target: { value: 'paid' } });
    expect(within(list).getAllByRole('row').slice(1).map((row) => (row as HTMLTableRowElement).cells[0]?.textContent)).toEqual(['B1', 'A1']);
    expect(screen.getByText('แสดง 2 จาก 5 รายการ')).toBeInTheDocument();
  });

  it('says when หักเงินเดือน is taken by share because the range holds part of a Statement', () => {
    const part = summarizeIpd([], [stm({ an: 'C1', total: 300 })], [{ docNo: '11093_IPUCS256810_01', cases: 2, adjrw2: 1, paid: 1200, salaryDeduct: 400 }], new Map());
    render(<IpdDashboard {...base} summary={part} />);
    fireEvent.click(screen.getByRole('tab', { name: 'รายงาน STM' }));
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

  it('says when nothing was discharged in the range and when HOSxP could not be read', () => {
    const none = summarizeIpd([], [], [], new Map());
    render(<IpdDashboard {...base} summary={none} overview={ipdOverview([], [], 'ok')} />);
    expect(screen.getByText('ไม่พบผู้ป่วยใน UC จาก HOSxP, REP หรือ Statement ที่จำหน่ายในช่วงวันที่ที่เลือก')).toBeInTheDocument();
    render(<IpdDashboard {...base} names="failed" overview={ipdOverview(summary.admissions, [], 'failed')} />);
    expect(screen.getByText('อ่านข้อมูลผู้ป่วยในจาก HOSxP ไม่สำเร็จ ยอด AN (HOSxP) จึงใช้จำนวน AN ใน REP / Statement แทน')).toBeInTheDocument();
  });
});

describe('IpdDashboard ภาพรวมผู้ป่วยในประจำวัน', () => {
  const daily = ipdDaily({
    wards: [{ ward: '01', name: 'หอผู้ป่วยในชาย', beds: 10, active: true }, { ward: '09', name: 'Home ward', beds: 5, active: true }],
    patients: [
      { an: 'T1', ward: '01', province: '47', regdate: '2026-12-23', dchdate: '', dchtype: '', summary: '' },
      { an: 'T2', ward: '09', province: '47', regdate: '2026-12-23', dchdate: '', dchtype: '', summary: '' },
      { an: 'T3', ward: '01', province: '40', regdate: '2026-12-01', dchdate: '2026-12-23', dchtype: '4', summary: '3' },
      { an: 'T4', ward: '01', province: '47', regdate: '2026-11-20', dchdate: '2026-12-01', dchtype: '1', summary: '1' }
    ]
  }, '2026-12-23');

  it('shows today’s cards and the chart summaries by ward between the six figures and the charts', () => {
    render(<IpdDashboard {...base} daily={daily} />);
    const section = screen.getByRole('region', { name: 'ภาพรวมผู้ป่วยในประจำวัน' });
    expect(section).toHaveTextContent('ข้อมูล ณ วันที่ 23 ธ.ค. 2569');
    expect(section).toHaveTextContent('Admit ภายในวัน2ราย');
    expect(section).toHaveTextContent('ส่งต่อ Refer1 ราย');
    expect(section).toHaveTextContent('อัตราครองเตียง (10 เตียง)10.0%');
    expect(section).toHaveTextContent('เตียงว่างพร้อมรับ: 9 เตียง');
    expect(section).toHaveTextContent('เกินกำหนด (>14 วัน)1 ราย (สะสม)');
    expect(within(section).getByRole('table', { name: 'การสรุปชาร์ตรายหอผู้ป่วย' }).querySelector('tbody')?.textContent).toBe('หอผู้ป่วยในชาย210150.0%เร่งรัด');
    const kpis = screen.getByRole('region', { name: 'สรุปการชนข้อมูล' });
    expect(kpis.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.compareDocumentPosition(screen.getByRole('heading', { name: 'เปรียบเทียบยอด AN แยกตามกลุ่มสิทธิ' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says so when the daily figures could not be read from HOSxP', () => {
    render(<IpdDashboard {...base} daily={null} />);
    expect(screen.getByRole('region', { name: 'ภาพรวมผู้ป่วยในประจำวัน' })).toHaveTextContent('อ่านข้อมูลประจำวันจาก HOSxP ไม่สำเร็จ');
  });
});
