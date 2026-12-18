import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { DpImportDialog } from './dp-import-dialog';

const years = [{ fy: 2570, count: 602, from: '2026-10-01', to: '2026-12-04', claim: 98775, eligible: 98775, flagged: 1, latestFile: 'export.csv', updatedAt: '2026-12-08T01:51:00.000Z' }];
const button = () => screen.getByRole('button', { name: 'นำเข้าไฟล์บริการฟื้นฟู' });

it('opens one popup from the heading button with the drop zone and the imported ปีงบ table', () => {
  render(<DpImportDialog years={years} keyReady />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(button());
  const dialog = screen.getByRole('dialog', { name: 'นำเข้าไฟล์บริการฟื้นฟู' });
  expect(within(dialog).getByLabelText('เลือกไฟล์บริการฟื้นฟู')).toBeInTheDocument();
  expect(within(dialog).getByRole('table', { name: 'ข้อมูลที่นำเข้าแล้ว' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'ลบข้อมูลปีงบ 2570' })).toBeInTheDocument();
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
});

it('closes only from its own buttons', () => {
  render(<DpImportDialog years={years} keyReady />);
  fireEvent.click(button());
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('says the encryption key is missing inside the popup', () => {
  render(<DpImportDialog years={[]} keyReady={false} />);
  fireEvent.click(button());
  expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('NATIONAL_ID_ENCRYPTION_KEY');
});
