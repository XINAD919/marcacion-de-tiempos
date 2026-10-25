# Reportes adicionales

Objective: add the reports the user accepted (1 Constancia de horas, 2 Consolidado por institución y sede, 7 Auditoría de correcciones; 6 dropped, see L3).
Branch: `feature/reportes-adicionales` · Delivery: ask-on-risk · Runner: `pnpm test` (vitest, DB-backed tests need the `medicion-tiempos-db-1` container) + `npx tsc --noEmit` + `pnpm build`.

## Specs

S1 — Constancia de horas por practicante (accepted proposal, verbatim):
> «las universidades y colegios piden certificar las horas. Hoy eso sale del Excel a mano.» Contenido: «datos de la persona, institución, fecha de inicio, horas requeridas y cumplidas, y el detalle día a día (entrada, salida, jornada). Las marcaciones manuales salen señaladas.» Filtros: «persona; o institución + período». Salida: «PDF o Excel listo para imprimir».
- Implementation decision (no PDF library in the project; adding one is a dependency change): printable HTML page (browser "Imprimir / Guardar como PDF") + Excel export of the daily detail.
- Scope v1: one person per constancia, with optional period (desde/hasta). Batch printing for a whole institución is out of v1 (task T6, pending).
- Only valid marks (`MARCACION_VALIDA`). Hours with `sumWorkedMs` and `jornadaMaximaHoras` cap. Voluntarios naturales (horasRequeridas 0): hours without goal or percentage.

S6 — Constancias en lote (accepted proposal, verbatim from S1): «Filtros: persona; o institución + período, para generar todas las constancias de una vez.»
- Page `/admin/reportes/constancias/lote` with the list filters (q, tipo, institución, sede) + desde/hasta; one constancia per printed page.
- Requires institución or sede (else ~2,700 pages); cap 300 per batch with a plain message to narrow by sede.
- Same document and same shaping function as the single constancia (no divergence). Logs fetched by relation filter (`user: where`), never `userId in [...]` (SQL Server 2,100-parameter limit).
- Entry: «Imprimir todas (N)» on the constancias list when institución or sede is filtered.

S2 — Consolidado por institución y sede (accepted proposal, verbatim):
> Cifras por institución o sede: «practicantes activos, horas acumuladas, avance promedio, cuántos están en curso, por finalizar o completados, y cuántos en riesgo (<25 %).» Filtros: «tipo de institución, sede, solo activos.» Salida: «tabla + exportar a Excel. Cada fila lleva a *Cumplimiento* con ese filtro ya puesto.»
- Reuse `progress.ts` / `buildReporteRow` logic; never re-implement worked-hours computation.

S3 — Auditoría de correcciones (accepted proposal, verbatim):
> «cada marcación manual, anulada, corregida o reasignada. Columnas: fecha, persona, acción, admin que la hizo, motivo, y valor anterior → nuevo (siguiendo `reemplazaAId`). Arriba, un resumen de correcciones por admin y por persona.» Filtros: «rango, admin, tipo de acción, persona.»
- Decision (L8): add columns. `AttendanceLog.accion` (VARCHAR(20) NULL: `registrar-entrada` | `registrar-salida` | `corregir` | `restaurar` | `reasignar`, set only on rows created by coordination) and `AttendanceLog.registradaEn` (DATETIME2 NULL, DEFAULT CURRENT_TIMESTAMP; rows before the migration stay NULL). Anular creates no row: it is the `anuladaEn` of a row not replaced by a corregir/reasignar copy.
- Rows from before the migration (accion NULL) get a deduced action, shown as deduced; their registration time is unknown.

S4 — Fix: the Cumplimiento "Exportar a Excel" button points to `/api/reportes/export`, but the route lives at `src/app/api/reportes/route.ts` (serves `/api/reportes`) → 404.

S5 — Sidebar: each new report gets its own item under ANÁLISIS (continuation of the sidebar split, commit f1858a5).

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S5 (split asistencia / cumplimiento) | inline | done | f1858a5 |
| T2 | S4 | inline | done (RED: route-exists test failed; GREEN after moving route) | 167badb |
| T3 | S1 | delegated (writer trigger a: parallel with T4, disjoint surfaces) | done | 17ddf99 |
| T4 | S2 | delegated (writer trigger a: parallel with T3, disjoint surfaces) | done | 178eda5 |
| T5 | S5 nav items + AGENTS.md + e2e smoke | inline (parent owns shared files) | done | see last commit |
| T6 | S6 batch printing | delegated (context backstop) | done | see commit |
| T7a | S3 columns + correccionService writes them | inline (Risk item 1: migration) | done | see commit |
| T7b | S3 audit report page + Excel + sidebar | delegated (context backstop) | done | see commit |

## Log

- L1 (2026-10-24, user): «vamos con las que recomiendas me gustan» — about the recommendation «Empezar por 1, 2, 6 y 7».
- L2: baseline with DB container up: 53 files / 424 tests pass; tsc clean.
- L3: Report 6 (jornadas sin salida histórico) already exists: `listPendientes` (`src/lib/server/marcacionesQuery.ts:190`) returns past-day entries without exit, shown as «Salidas sin marcar» in Marcaciones de hoy with «Registrar salida». Dropped as redundant.
- L4: Correction rows store no action kind and no creation time (`correccionService.ts`); action can only be inferred (corregir to the same time looks like restaurar), and a manual registration has no "when it was registered". Needs user decision: infer vs. add columns (migration).
- L5: seam check: vitest 57 files / 461 tests pass; tsc clean (after removing stale `.next/dev/types` referencing the moved route); eslint 0 errors; `pnpm build` OK; e2e `e2e/reportes.spec.ts` (read-only) 3/3 pass.
- L6: real page load surfaced duplicate React keys for identical tramos in the constancia (`21:50 – 21:50`); fixed by keying by index before commit 17ddf99.
- L7: `load(scope, soloActivos=false)` change in reporteService is additive; existing callers keep `estado: undefined` in `whereFor`; `reporteService.test.ts` asserts Cumplimiento rows gain no fields.
- L8 (2026-10-24, user): «AGREGUEMOSLOS» — answer to: deduce the action or add the `accion` and `registrada_en` columns.
- L9: T7a RED 4 tests failed → GREEN 23/23 in correccionService.test.ts; migration 20261025022643_auditoria_correcciones applied with `migrate deploy`; dev DB check: 112 existing rows, all `registradaEn` NULL and `accion` NULL.
- L10: T7b seam check: vitest 59 files / 480 tests pass; tsc clean; eslint 0 errors; build OK; e2e reportes 3/3 (writer run, no React warnings).
- L11: independent verifier (Risk item 1): S1–S5 met, no blockers; migrate status up to date, migrate diff empty; 480 tests, tsc clean. Advisories: Consolidado → Cumplimiento link does not carry «solo activos»; legacy deduced events without fecha only under «Todo»; future fechaInicio gives an empty default period.
- L12 (2026-10-24, user): «y aplicaquemos lo de los pendientes» → chose «Hora del carnet en Bogotá» and «Link Consolidado → Cumplimiento». Cumplimiento gained an Estado filter (screen + Excel); group links carry tipo, institución/sede and «solo activos»; carnet timestamp fixed to America/Bogota. 488 tests, tsc, build, e2e 3/3 pass.
- L13 (2026-10-24, user): «vamos con las constancias en lote (T6)».
- L14: T6 verified: 497 tests, tsc, eslint 0 errors, build, react-doctor (only the documented false positive). e2e lote test was skipping on a dropdown hydration race; made deterministic (read-only Prisma lookup + URL filter) and added a print-media check (sidebar hidden, break-after page on all but the last constancia); 4/4 twice.
