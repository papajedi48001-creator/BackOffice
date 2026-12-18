# Monitor IPD overview vs HOSxP Implementation Plan

**Goal:** หน้าภาพรวม Monitor IPD แบบ Gemini ที่นับ AN จาก HOSxP เทียบ REP/STM
**Spec:** docs/superpowers/specs/2026-12-18-monitor-ipd-overview-hosxp-design.md

- [ ] Task 1: `ipdAdmissionQuery(start, end)` + `readIpdAdmissions` ใน `ipd-reader.ts` (test: SQL อ่านอย่างเดียว, bind ช่วงวันที่และรหัส UC, join pttype/patient) — `pnpm --filter @backoffice/core test ipd-reader`
- [ ] Task 2: `ipdOverview(admissions, hosxp)` ใน `ipd-overview.ts` (tests: ยังไม่ส่ง, ติด C, ได้รับแล้ว, กลุ่มจาก chwpart, CMI ÷ AN HOSxP, รายเดือน, ไม่พบใน HOSxP, HOSxP อ่านไม่ได้) — `pnpm --filter @backoffice/core test ipd-overview`
- [ ] Task 3: `summarizeIpd` ให้กลุ่มกับ AN ที่มีแต่ STM ตามอัตราจ่าย (test ใน ipd-summary.test.ts)
- [ ] Task 4: `IpdService.load` อ่าน admissions HOSxP แล้วคืน `overview` + `hosxp` status (integration test)
- [ ] Task 5: หน้าเว็บแท็บภาพรวมใหม่ (`ipd-overview.tsx`) + CSS + tests (แท็บกลุ่มกรอง, การ์ดกลุ่มคลิก, ค้นหา/กรองสถานะ, ไม่มีหัวข้อ "แดชบอร์ดติดตาม…") — `pnpm --filter @backoffice/web test ipd`
- [ ] Verify: `pnpm lint && pnpm typecheck && pnpm test`, `git diff --check`, integration with MariaDB, screenshot
