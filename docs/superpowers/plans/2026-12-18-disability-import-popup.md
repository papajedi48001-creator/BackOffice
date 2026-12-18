# Plan: นำเข้าไฟล์บริการฟื้นฟู เป็น popup

Spec: `docs/superpowers/specs/2026-12-18-disability-import-popup-design.md`

- [x] 1. `DpImportDialog` (`apps/web/src/app/(app)/money/disability/dp-import-dialog.tsx`): FormDialog with `DpUploadPanel` + `DpFiles`. Failing test `dp-import-dialog.test.tsx`: button opens dialog named นำเข้าไฟล์บริการฟื้นฟู containing the drop zone and the ปีงบ table; ยกเลิก closes; key-missing alert. Move `dp-upload`/`dp-files` (+tests) up from `files/`; `DpUpload` becomes `DpUploadPanel({ onBusyChange })`.
- [x] 2. Page heading: `page.tsx` renders `.page-heading` with the dialog for managers, loading summaries. Remove `/money/disability/files` from `modules.ts` (+ `modules.test.ts`), files page redirects to `?tab=dp`.
- [x] 3. `dp-dashboard.tsx`: drop the files link; empty state points at the button (update `dp-dashboard.test.tsx`).
- [x] 4. CSS: wide dialog for the table.

Verify: `pnpm --filter @backoffice/web exec vitest run src/app/(app)/money/disability src/lib/modules.test.ts`, then `pnpm lint && pnpm typecheck && pnpm test`, `git diff --check`.
