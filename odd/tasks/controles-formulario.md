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
| T1 | S1 Select + combobox restyle + usuario form Sede | inline (no writer reason) | pending | |
| T2 | S2 + S1 shared filter bar (FilterSelect + FilterChips) on all filter bars | inline | pending | |
| T3 | S4 TimePicker + pure time helpers (unit-tested) + all time fields | inline | pending | |
| T4 | S3 DatePicker / DateRangePicker + presets helpers + dependency | inline, own commit (Risk item 5) | pending | |
| T5 | AGENTS.md patterns + e2e smoke | inline | pending | |

## Log

L1 (2026-10-24, user, verbatim): «mejoremos los estilos de los desplegables y creemos otro componente para fechas y rangos de fechas ya que lo usamos mucho en los filtros y formularios, tambien un componente de tips para visualizar de manera mas facil los filtros aplicados, tambien otro para el selector de horas, para que sea mas user friendly»
L2 (2026-10-24, user): «no usemos speckit, no recuerdas que estamos usando gentle-ai?» → no superpowers spec/plan docs; ODD feature document only.
L3 Baseline before changes: `tsc` clean, `pnpm test` 59 files / 488 tests passing.
