# monitor กายภาพบำบัด — plan

Spec: `docs/superpowers/specs/2026-12-17-physio-monitor-design.md`. Branch `claude/project-thread-xnswip`.

## Tasks

- [x] **1. Page key.** `moneyPageSchema` gains `physio` (`packages/contracts/src/smart-money.ts`); failing test first in
  `smart-money.test.ts` and `money-access.test.ts`.
  Verify: `pnpm --filter @backoffice/contracts test && pnpm --filter @backoffice/core exec vitest run src/smart-money/money-access.test.ts`
- [x] **2. Summary (pure).** `packages/core/src/smart-money/physio-summary.ts`: `PhysioVisit`, `PhysioItem`, `PhysioData`,
  `summarizePhysio(data, rules)` → totals, groups, top5 ICD, workload, equipment, payer mix, periods, items, doctors, visit list.
  Failing tests in `physio-summary.test.ts` (counts, new/old, IPD/after hours, top 5, modality split, gauges, no-show, change %).
  Verify: `pnpm --filter @backoffice/core exec vitest run src/smart-money/physio-summary.test.ts`
- [x] **3. Reader + service.** `physio-reader.ts` (SQL with bound `015`, SELECT guard, READ ONLY, optional `oapp` read),
  `physio-service.ts` (NOT_CONFIGURED / HOSXP_FAILED). Tests: `physio-reader.test.ts` (SQL guard, params), `physio-service.test.ts`,
  `physio-reader.integration.test.ts` (fake HOSxP: `ovst.main_dep`, `vsttime`, `doctor`, `oapp`). Grant `oapp` in
  `infra/hosxp/grant-backoffice-api.sql` (hosxp-grants test).
  Verify: `pnpm --filter @backoffice/core exec vitest run src/smart-money/physio src/hosxp-grants.test.ts`
- [x] **4. Web page.** `lib/hosxp.ts` `physioService`; `lib/money-pages.ts`; `lib/modules.ts` menu + `modules.test.ts`; i18n
  `moneyPhysio`; `app/(app)/money/physio/{page.tsx, physio-load.ts, physio-dashboard.tsx, physio-hero.tsx}`; styles in
  `styles.css`; search-card list in `search-cards.test.ts`. Failing tests `physio-dashboard.test.tsx`, `physio-hero.test.tsx`.
  Verify: `pnpm --filter @backoffice/web exec vitest run src/app/\(app\)/money/physio src/lib/modules.test.ts src/search-cards.test.ts`
- [x] **5. Verify.** `pnpm lint && pnpm typecheck && pnpm test`, `git diff --check`, screenshot 1280/390 with demo data.
- [ ] **6. PR**, GRANT for `oapp` to the user, merge on green CI.

## Round 2 (2026-12-18)

- [x] Task 7: `.physio-split` 25/75 (test: ผู้ให้บริการ table sits in `.physio-split`). Verify: `pnpm --filter @backoffice/web exec vitest run "src/app/(app)/money/physio/"`.
- [ ] Task 8: `packages/core/src/smart-money/physio-satisfaction.ts` — `parsePhysioSatisfaction(csv)`, `summarizePhysioSatisfaction(rows, start, end)`; tests first in `physio-satisfaction.test.ts`. Verify: `pnpm --filter @backoffice/core exec vitest run src/smart-money/physio-satisfaction.test.ts`.
- [ ] Task 9: `apps/web/src/lib/money/physio-satisfaction.ts` `readPhysioSatisfaction(fetcher)` (timeout, revalidate 300, null on failure, logs code only); `loadPhysioPage` loads it beside HOSxP; hero card shows it. Tests first in the reader, physio-load and physio-hero tests.
- [ ] Task 10: lint, typecheck, full test, review, PR, merge on green.
