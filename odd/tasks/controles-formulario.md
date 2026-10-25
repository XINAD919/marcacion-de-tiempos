# Controles de formulario

Objective: branded Select, DatePicker / DateRangePicker, TimePicker and FilterChips components, applied to the admin filters and forms (mockups approved 2026-10-24).
Branch: `feature/controles-formulario` · Delivery: ask-on-risk · Runner: `pnpm test` (vitest, node env, `*.test.ts` only) + `npx tsc --noEmit` + `pnpm lint` + `pnpm build` + Playwright smoke.

## Specs

S1 — Desplegables. User: «mejoremos los estilos de los desplegables»; «en los filtros y el formulario de creacion/edicion de estudiantes, no tienen estilos, se ven muy planos y otros estan con los estilo default». Approved mockup: own popup list (Archivo, highlight `bone-2`, ✓ in red-ink on the selected option, shadow only on the floating list, "inactiva" meta), search box + groups for long lists (instituciones). Native `<select>` lists are replaced everywhere in admin (usuario form Sede; filters of Usuarios, Marcaciones, Reportes, Cumplimiento, Consolidado, Auditoría). The existing `InstitucionCombobox` is restyled, not rewritten.

S2 — Tips de filtros. User: «un componente de tips para visualizar de manera mas facil los filtros aplicados». Approved mockup: filter dropdowns always stay in place (with a count when applied); applied filters go to a row "Filtrando por" with one pill chip per filter (`Etiqueta: valor ✕`) and "Quitar todos". Must keep the dark tone used by Cumplimiento. URLs and query params do not change.

S3 — Fechas y rangos. User: «creemos otro componente para fechas y rangos de fechas ya que lo usamos mucho en los filtros y formularios»; on the mockup: «fecha sola y rango los veo super bien». Date: trigger with calendar icon, `Lun 5 oct 2026`, calendar starting Monday, today outlined, selected in red, footer "Hoy" / "Borrar"; typing the date by hand still works. Range: presets on the left (Hoy, Últimos 7 días, Este mes, Mes pasado, Desde su inicio, Personalizado), two months, first click = desde, second = hasta, Cancelar / Aplicar. Submitted values stay `YYYY-MM-DD` with the same field names (`fechaInicio`, `desde`, `hasta`).
- Decision (assistant's call, stated to the user): calendar built on `react-day-picker` (same library as the shadcn Calendar). New dependency → Risk item 5.

S4 — Selector de hora. User: «me gusta mas la b pero mejoremoslo , que solo aparezca 1 hora y minuto, y que se pueda incrementar de 1 en 1 o que puedan escribir la hora directamente»; on v2: «perfecto». Approved v2: one hour and one minute shown big, ▲▼ step 1 (hold repeats; 59→00 carries to the hour), each number typeable (2 digits jump to the minute; ↑↓ keys), a. m. / p. m. toggle, "Ahora" and "Listo"; the closed field also accepts typing (`8:07`). Stored value stays 24 h `HH:mm`. Applies to usuario form (horario, natural horario), sede dialog, correcciones dialogs.

Anti-goals: no change to server actions, query params or stored formats; kiosk untouched; no new colors/fonts/radii outside the brand tokens; nothing becomes keyboard-inaccessible.

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1 Select + combobox restyle + usuario form Sede | inline (no writer reason) | done (e2e instituciones/avisos green) | 96cac57 |
| T2 | S2 + S1 shared filter bar (FilterSelect + FilterChips) on all filter bars | inline | done | 3ad2a2d |
| T3 | S4 TimePicker + pure time helpers (unit-tested) + all time fields | inline | done (RED: module missing → GREEN 11/11; e2e 4/4) | 74e7617 |
| T4 | S3 DatePicker / DateRangePicker + presets helpers + dependency + usuario form fechaInicio | inline, own commit (Risk item 5) | done (RED: module missing → GREEN 9/9) | see T4 commit |
| T5 | AGENTS.md patterns + e2e `controles.spec.ts` (no data writes) | inline | done | see T5 commit |
| T6 | S3 DateRangePicker on the constancia period, individual and lote (`desde`/`hasta`, `submitOnApply`, `inicio`, `sinFechas`) | inline | done (e2e range test closes R3-003) | see T6 commit |

## Log

L1 (2026-10-24, user, verbatim): «mejoremos los estilos de los desplegables y creemos otro componente para fechas y rangos de fechas ya que lo usamos mucho en los filtros y formularios, tambien un componente de tips para visualizar de manera mas facil los filtros aplicados, tambien otro para el selector de horas, para que sea mas user friendly»
L2 (2026-10-24, user): «no usemos speckit, no recuerdas que estamos usando gentle-ai?» → no superpowers spec/plan docs; ODD feature document only.
L3 Baseline before changes: `tsc` clean, `pnpm test` 59 files / 488 tests passing.
L4 T2 decisions: a filter at its default value with no offValue (Auditoría «Período») is not shown as a chip (it could not be removed); «Quitar todos» sets every filter to its offValue and clears q. Empty-state «Quitar filtros» buttons stay.
L5 T3: usuario form horaInicio/horaFin became controlled by `plan` state (proponer used to write the DOM input); `precargar` invariant kept via `propuesta()`.
L6 Blocker found during T4: another session works uncommitted in this same tree (constancias en lote: constancias/[userId]/page.tsx, constancia.ts, e2e/reportes.spec.ts…) and HEAD is now this branch. Constancia range picker waits; asked the user how to separate the trees.
L7 (2026-10-24, user chose «Worktree para mí»): main tree went back to `feature/reportes-adicionales` with the other session's uncommitted work intact; this feature continues in `../medicion-tiempos-worktrees/controles-formulario` (own node_modules: tfjs-node and canvas needed `pnpm rebuild`; e2e on port 3100 via a temporary config, never the other session's dev server on 3000).
L8 Bug caught by the new e2e (T4): typing the minute did nothing because React events from the picker's portal bubble to the user form's `onChange`, which re-read the controlled hidden inputs from the DOM one render late and overwrote the new value. Fix: the form only re-reads `horasRequeridas` (the one uncontrolled field). Introduced in T3 (74e7617), fixed in the T4 commit.
L9 Closing checks (worktree): `pnpm test` 61 files / 508 tests (488 baseline + 20 new); `tsc` clean; `pnpm lint` 0 errors (1 pre-existing warning in cumplimiento/page.tsx from 6884f89); `pnpm build` OK; Playwright 13/13. Screenshots checked at 1366×768: filters + chips (light and dark), Select, TimePicker, DatePicker.
L10 Native review of T4–T5 (lenses risk + reliability, lineage review-4102301c67a98018): approved and acknowledged. Advisories: R3-001 hold-to-repeat e2e depended on a fixed 900 ms wait → now `expect.poll`; R3-002 clicking the selected day did nothing → now confirms and closes (e2e added); R3-003 DateRangePicker has no browser test yet → covered by T6 when the constancia uses it.
L11 (2026-10-24, user): «si borremoslo y hagamos el T6». Worktree removed after merging into `feature/reportes-adicionales` (branch kept, merged). T6 on that branch: both constancia pages use DateRangePicker; «Actualizar período» buttons removed (Aplicar submits). Lote: empty range means «desde el inicio de cada persona» → new `sinFechas` option. Range calendar hides outside days (they duplicated the range across both grids). e2e note: the GET form reloads the page, so tests retry opening until hydrated.
L12 Checks: `pnpm test` 522/522; `tsc` and lint clean; Playwright 14/15 — the failure is envio-carnets refusing to run against the user's dev server without MAIL_TRANSPORT=json (environmental guard; it passed on its own server earlier).
