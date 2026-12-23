import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { summarizePhysio, type PhysioItem, type PhysioVisit } from '@backoffice/core';
import { PhysioHero } from './physio-hero';

// Made-up rows only.
const visit = (vn: string, hn: string, o: Partial<PhysioVisit> = {}): PhysioVisit => ({ vn, hn, date: '2026-12-01', time: '09:00:00', an: '', pttype: '89', pttypeName: 'UC', hipdata: 'UCS', doctorName: 'นักกายภาพ ก', patientName: `ผู้ป่วยสมมติ ${hn}`, pdx: 'M545', pdxName: 'Low back pain', pdxGroup: 'M54', pdxGroupName: 'Dorsalgia', ...o });
const item = (vn: string, itemName: string): PhysioItem => ({ vn, icode: itemName, income: '12', incomeName: '', itemName, isDrug: false, qty: 1, amount: 100 });
const rules = { rightMap: {}, afterHoursFrom: '16:00' };
const summary = summarizePhysio({
  visits: [visit('v1', 'h1'), visit('v2', 'h2', { an: '6900', pdxGroup: 'I63', pdxGroupName: 'Cerebral infarction' }), visit('v3', 'h3', { pttype: '10', pttypeName: 'ข้าราชการ', hipdata: 'OFC' }), visit('v4', 'h1', { date: '2026-12-02', doctorName: 'นักกายภาพ ข' })],
  items: [item('v1', 'Ultrasound'), item('v1', 'Exercise'), item('v2', 'Traction'), item('v3', 'Ultrasound'), item('v4', 'Exercise')],
  returningHns: ['h1'], previousVisits: 2, appointments: { total: 20, missed: 1 }
}, rules);

describe('PhysioHero', () => {
  it('shows the four top cards with visits, change, OPD/IPD, new and returning, and no-show', () => {
    render(<PhysioHero summary={summary} />);
    const visits = screen.getByRole('region', { name: 'ปริมาณผู้รับบริการรวม' });
    expect(visits).toHaveTextContent('4▲ 100% เทียบช่วงก่อน');
    expect(visits).toHaveTextContent('OPD 75% | IPD 25%');
    expect(visits).toHaveTextContent('เคสใหม่ 2 | เคสเก่า 1');
    expect(screen.getByRole('region', { name: 'อัตราผู้ป่วยขาดนัด' })).toHaveTextContent('5%');
    expect(screen.getByRole('region', { name: 'อัตราผู้ป่วยขาดนัด' })).toHaveTextContent('ขาดนัด 1 จาก 20 นัด (ถึงเมื่อวาน)');
  });

  it('marks the cards HOSxP cannot fill as รอข้อมูล', () => {
    render(<PhysioHero summary={summary} />);
    for (const name of ['เวลารอคอยเฉลี่ย', 'ผลสัมฤทธิ์การรักษา', 'Patient Education']) {
      const card = screen.getByRole('region', { name });
      expect(card).toHaveTextContent('รอข้อมูล');
      expect(card).toHaveTextContent('ยังไม่มีข้อมูลใน HOSxP');
    }
    expect(screen.getByRole('region', { name: 'ปริมาณผู้รับบริการรวม' })).not.toHaveTextContent('ยังไม่มีข้อมูลใน HOSxP');
  });

  it('shows ความพึงพอใจเฉลี่ย from the Google Form sheet, or why it is waiting', () => {
    const { unmount } = render(<PhysioHero summary={summary} satisfaction={{ responses: 12, average: 4.63, percent: 93 }} />);
    const card = screen.getByRole('region', { name: 'ความพึงพอใจเฉลี่ย' });
    expect(card).toHaveTextContent('4.63/ 5');
    expect(card).toHaveTextContent('คิดเป็น 93% · จาก 12 แบบประเมิน');
    expect(card).not.toHaveTextContent('รอข้อมูล');
    unmount();
    const { unmount: second } = render(<PhysioHero summary={summary} satisfaction={{ responses: 0, average: 0, percent: 0 }} />);
    expect(screen.getByRole('region', { name: 'ความพึงพอใจเฉลี่ย' })).toHaveTextContent('รอข้อมูลยังไม่มีแบบประเมินในช่วงนี้');
    second();
    render(<PhysioHero summary={summary} satisfaction={null} />);
    expect(screen.getByRole('region', { name: 'ความพึงพอใจเฉลี่ย' })).toHaveTextContent('รอข้อมูลอ่าน Google Sheet ไม่ได้');
  });

  it('draws the diagnoses, workload, gauges and payer mix', () => {
    render(<PhysioHero summary={summary} />);
    const diagnoses = screen.getByRole('region', { name: 'กลุ่มโรค 5 อันดับแรก' });
    expect(within(diagnoses).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1. Dorsalgia (M54)67%', '2. Cerebral infarction (I63)33%']);
    const workload = screen.getByRole('region', { name: 'ภาระงานนักกายภาพบำบัด' });
    expect(workload).toHaveTextContent('เฉลี่ย 2 เคส / วัน / คน');
    expect(within(workload).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['นักกายภาพ ก3/วัน', 'นักกายภาพ ข1/วัน']);
    expect(workload).toHaveTextContent('สัดส่วน Manual Therapy: 40% | 🩹 สัดส่วน Modality: 60%');
    const equipment = screen.getByRole('region', { name: 'การใช้ทรัพยากรเครื่องมือ' });
    expect(equipment).toHaveTextContent('Ultrasound50% Mid');
    expect(equipment).toHaveTextContent('Traction25% Normal');
    const payers = screen.getByRole('region', { name: 'สัดส่วนสิทธิการรักษา / รายได้' });
    expect(within(payers).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['บัตรทอง (UC)67%', 'สิทธิข้าราชการ33%']);
  });

  it('dims the other slices when a legend row is picked, and undims on a second click', () => {
    render(<PhysioHero summary={summary} />);
    const payers = screen.getByRole('region', { name: 'สัดส่วนสิทธิการรักษา / รายได้' });
    const [uc, ofc] = within(payers).getAllByRole('button');
    fireEvent.click(uc!);
    expect(uc).toHaveAttribute('aria-pressed', 'true');
    expect(ofc!.closest('li')).toHaveClass('is-dim');
    fireEvent.click(uc!);
    expect(ofc!.closest('li')).not.toHaveClass('is-dim');
  });

  it('hydrates without a mismatch when motion is allowed (the server prints the final numbers too)', async () => {
    const html = renderToString(<PhysioHero summary={summary} />);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const recoverable: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, <PhysioHero summary={summary} />, { onRecoverableError: (error) => recoverable.push(error) }); });
    expect(recoverable).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    // Unmount so the count-up animation stops before the test environment is torn down.
    act(() => root?.unmount());
    errors.mockRestore(); vi.unstubAllGlobals(); host.remove();
  });
});
