import { redirect } from 'next/navigation';

/** นำเข้าไฟล์บริการฟื้นฟู moved into a popup on กองทุนฟื้นฟูสมรรถภาพ; old links land on its บริการฟื้นฟู (Point) tab. */
export default function DpFilesPage() {
  redirect('/money/disability?tab=dp');
}
