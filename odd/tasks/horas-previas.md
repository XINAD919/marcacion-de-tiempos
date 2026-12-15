# Horas previas a la app

Objective: coordinación can record, per user, the hours a person already had before the app (kept on paper), and every accumulated-hours figure includes them.
Branch: `main` (user preference: no branch unless asked) · Delivery: ask-on-risk · Runner: `pnpm test` (vitest) + `pnpm exec tsc --noEmit` + `pnpm lint` + `pnpm build` + react-doctor.

## Specs

S1 — Campo en el usuario. User: «nos pidieron tener un campo en los usuarios en donde puedan definir las horas que tenian antes de pasar a la app, entonces pensaba en un check o switch de tiene horas registradas y que el admin las pueda agregar manualmente».
- Decision (agreed): one persisted value `User.minutosPrevios Int @default(0)`; the switch «Tiene horas registradas antes de la app» is UI only (shows/hides the field; off → 0). Never a stored boolean plus a number.
- Applies to practicantes and voluntarios naturales (both accumulate hours).
- Input in hours: integer, decimal with comma or dot («126,5»), or «126:30». Must be > 0 and ≤ 5000 h when the switch is on.

S2 — Suma en todos los totales. `horas acumuladas = minutosPrevios + sumWorkedMs(logs)` in: Cumplimiento (pantalla y Excel), Consolidado, Asistencia (estado completado), perfil del practicante, salida del kiosko («horas acumuladas»), lista de constancias and «Horas acumuladas totales» of the constancia. Period-only figures (jornada del día, horas del período de la constancia, detalle diario) do NOT include them.
- Added in one place: `buildReporteRow` and one helper next to `sumWorkedMs`.

S3 — Constancia. Previous hours have no dates: shown as a separate line «Horas antes del sistema» (only when > 0); they count in the total, not in the period.

S4 — Trazabilidad. Agreed: «Como mínimo guardaría quién lo modificó y cuándo». Store `minutosPreviosEditadoEn` and `minutosPreviosEditadoPorId` (FK Admin) when the value changes; the form shows the last change.

S5 — Importación: unchanged. User: «la verdad nos dijeron que el excel que tienen ahora solo tiene el registro de usuarios no registro de tiempos ese lo manejan manual». No import column.

Anti-goals: no double source of truth (boolean + number); no total that forgets the previous hours (kiosk vs report mismatch); period figures must not change.

## Tasks

- [ ] T1 (S1, S4) — schema + migration, validation, service, form switch + field, audit display. Route: inline.
- [ ] T2 (S2, S3) — sum in buildReporteRow / kiosk / constancias, perfil + constancia display, Cumplimiento export column. Route: inline.
- [ ] T3 — docs (AGENTS.md modelo de datos), full checks, react-doctor.

## Log

L1 (2026-12-14) — original request: «nos pidieron tener un campo en los usuarios en donde puedan definir las horas que tenian antes de pasar a la app, entonces pensaba en un check o switch de tiene horas registradas y que el admin las pueda agregar manualmente».
L2 (2026-12-14) — user: «si dale, aunque la verdad nos dijeron que el excel que tienen ahora solo tiene el registro de usuarios no registro de tiempos ese lo manejan manual» → import column dropped (S5).
L3 — baseline: 576 tests passing (with DB container up), tsc clean.
