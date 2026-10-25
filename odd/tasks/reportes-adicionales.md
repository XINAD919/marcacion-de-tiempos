# Reportes adicionales

Objective: add the reports the user accepted (1 Constancia de horas, 2 Consolidado por institución y sede, 7 Auditoría de correcciones; 6 dropped, see L3).
Branch: `feature/reportes-adicionales` · Delivery: ask-on-risk · Runner: `pnpm test` (vitest, DB-backed tests need the `medicion-tiempos-db-1` container) + `npx tsc --noEmit` + `pnpm build`.

## Specs

S1 — Constancia de horas por practicante (accepted proposal, verbatim):
> «las universidades y colegios piden certificar las horas. Hoy eso sale del Excel a mano.» Contenido: «datos de la persona, institución, fecha de inicio, horas requeridas y cumplidas, y el detalle día a día (entrada, salida, jornada). Las marcaciones manuales salen señaladas.» Filtros: «persona; o institución + período». Salida: «PDF o Excel listo para imprimir».
- Implementation decision (no PDF library in the project; adding one is a dependency change): printable HTML page (browser "Imprimir / Guardar como PDF") + Excel export of the daily detail.
- Scope v1: one person per constancia, with optional period (desde/hasta). Batch printing for a whole institución is out of v1 (task T6, pending).
- Only valid marks (`MARCACION_VALIDA`). Hours with `sumWorkedMs` and `jornadaMaximaHoras` cap. Voluntarios naturales (horasRequeridas 0): hours without goal or percentage.

S2 — Consolidado por institución y sede (accepted proposal, verbatim):
> Cifras por institución o sede: «practicantes activos, horas acumuladas, avance promedio, cuántos están en curso, por finalizar o completados, y cuántos en riesgo (<25 %).» Filtros: «tipo de institución, sede, solo activos.» Salida: «tabla + exportar a Excel. Cada fila lleva a *Cumplimiento* con ese filtro ya puesto.»
- Reuse `progress.ts` / `buildReporteRow` logic; never re-implement worked-hours computation.

S3 — Auditoría de correcciones (accepted proposal, verbatim):
> «cada marcación manual, anulada, corregida o reasignada. Columnas: fecha, persona, acción, admin que la hizo, motivo, y valor anterior → nuevo (siguiendo `reemplazaAId`). Arriba, un resumen de correcciones por admin y por persona.» Filtros: «rango, admin, tipo de acción, persona.»
- BLOCKED on a data decision: `AttendanceLog` has no action-kind nor creation timestamp (see L4).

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
| T6 | S1 batch printing per institución | — | pending, out of v1 | |
| T7 | S3 | — | blocked on user decision (L4) | |

## Log

- L1 (2026-10-24, user): «vamos con las que recomiendas me gustan» — about the recommendation «Empezar por 1, 2, 6 y 7».
- L2: baseline with DB container up: 53 files / 424 tests pass; tsc clean.
- L3: Report 6 (jornadas sin salida histórico) already exists: `listPendientes` (`src/lib/server/marcacionesQuery.ts:190`) returns past-day entries without exit, shown as «Salidas sin marcar» in Marcaciones de hoy with «Registrar salida». Dropped as redundant.
- L4: Correction rows store no action kind and no creation time (`correccionService.ts`); action can only be inferred (corregir to the same time looks like restaurar), and a manual registration has no "when it was registered". Needs user decision: infer vs. add columns (migration).
- L5: seam check: vitest 57 files / 461 tests pass; tsc clean (after removing stale `.next/dev/types` referencing the moved route); eslint 0 errors; `pnpm build` OK; e2e `e2e/reportes.spec.ts` (read-only) 3/3 pass.
- L6: real page load surfaced duplicate React keys for identical tramos in the constancia (`21:50 – 21:50`); fixed by keying by index before commit 17ddf99.
- L7: `load(scope, soloActivos=false)` change in reporteService is additive; existing callers keep `estado: undefined` in `whereFor`; `reporteService.test.ts` asserts Cumplimiento rows gain no fields.
