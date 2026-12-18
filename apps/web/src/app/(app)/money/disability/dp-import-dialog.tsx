'use client';

import { useState } from 'react';
import type { DpYearSummary } from '@backoffice/core';
import { FormDialog } from '../../../../components/form-dialog';
import { DpFiles } from './dp-files';
import { DpUploadPanel } from './dp-upload';

const TITLE = 'นำเข้าไฟล์บริการฟื้นฟู';

/**
 * ปุ่ม นำเข้าไฟล์บริการฟื้นฟู at the top right of กองทุนฟื้นฟูสมรรถภาพ (ผู้ดูแล Smart Money only; every API call checks again).
 * One popup holds the drop zone, its result lines and the ข้อมูลที่นำเข้าแล้ว table with ลบ; it cannot close while a file is importing.
 */
export function DpImportDialog({ years, keyReady }: { years: readonly DpYearSummary[]; keyReady: boolean }) {
  const [busy, setBusy] = useState(false);
  return <FormDialog title={TITLE} triggerLabel={TITLE} wide isSubmitting={busy} onOpenChange={(open) => { if (!open) setBusy(false); }}>
    <div className="dp-import">
      {!keyReady && <p className="money-alert" role="alert">ยังไม่ได้ตั้งค่ากุญแจเข้ารหัสข้อมูลผู้ป่วย (NATIONAL_ID_ENCRYPTION_KEY) จึงนำเข้าไฟล์ไม่ได้ ติดต่อผู้ดูแลระบบ</p>}
      <DpUploadPanel onBusyChange={setBusy} />
      <DpFiles years={years} />
    </div>
  </FormDialog>;
}
