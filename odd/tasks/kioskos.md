# Kioskos identificados por IP

Objective: the server identifies each kiosk by its client IP (no longer the hardcoded `DEVICE_ID = "kiosko-1"` sent by the browser); coordinación assigns kiosk number and sede from Configuración and can see how many kiosks exist.
Branch: `feature/kioskos` · Delivery: ask-on-risk · Runner: `pnpm test` (vitest) + `pnpm exec tsc --noEmit` + `pnpm lint` + `pnpm build` + Playwright smoke + react-doctor.

## Specs

S1 — Identificación en el servidor. User: «cogeriamos la ip y el numero de kiosko asociado y asi podriamos diferenciar». The kiosk IP is resolved on the server from `x-forwarded-for`, taking the **last** entry (the one the reverse proxy appended; Next fills it from the socket only when absent, `node_modules/next/dist/server/base-server.js:612`). IPv4-mapped IPv6 (`::ffff:a.b.c.d`) is normalized to `a.b.c.d`. The browser no longer sends `deviceId`; if it does, it is ignored. Face and QR marks record the kiosk (FK) and the source IP.

S2 — Kioskos detectados. User: «a mi se me ocurrio que se pudiera configurar desde la app en cofiguraciones». A kiosk is detected automatically: when `/marcacion` loads (and periodically while open) or a mark arrives from an IP with no kiosk, a kiosk row is created for that IP with no number ("sin registrar"). Coordinación never types IPs by hand.

S3 — Permitir y avisar. User, choosing between blocking and allowing unregistered kiosks: «Permitir y avisar». An unregistered kiosk can mark normally; the mark is stored linked to its (unregistered) kiosk, and Configuración warns that there are unregistered kiosks marking.

S4 — Configuración › Kioskos. User: «configurar desde la app en cofiguraciones … el numero de kiosko asociado … saber cuantos kioskos hay». A Kioskos section in Configuración lists every kiosk: number (or «Sin registrar»), sede, IP, last activity and state (en línea / sin conexión), with the count of kiosks. Coordinación registers/edits a kiosk: number (whole number ≥ 1, unique among kiosks) and sede (optional, active sedes). Errors in plain Spanish on the field; toast via `notificar`.
- Assumption (stated, not asked): «en línea» = activity in the last 3 minutes; the kiosk page reports activity every minute.

S5 — Kiosko en pantalla y en sedes. Assumption derived from the mockup 1c header «SEDE CENTRO · PUNTO 2» and the pending AGENTS.md item «Estado de los kioskos en las tarjetas de sede (4f)»: the kiosk screen shows its sede and number when registered; each sede card shows how many kiosks it has and how many are en línea.

Anti-goals: no blocking of unregistered kiosks; existing attendance rows are not rewritten (old rows keep `deviceId = "kiosko-1"` and no kiosk link); manual marks by coordinación keep `deviceId = "coordinacion"`; no IP typing in the UI; kiosk screen stays free of admin controls.

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1 S2 S3: `Kiosko` model + `AttendanceLog.kioskoId` (migration), `clientIp` helper, `kioskoService` (identify/touch, list, save, counts by sede), marcación routes ignore `deviceId` and store IP + kiosk, `POST /api/marcacion/kiosko` | inline, own commit (Risk item 1: migration; item 2: trust of a request header) | done (RED: modules missing / kiosk not created / deviceId required → GREEN 40/40; full suite 551/551; tsc + lint clean) | 1669d7a |
| T2 | S4: Configuración › Kioskos (table, dialog, warning, server action, parser) | delegated (writer trigger a: parallel with T3, disjoint surfaces) | done (RED kioskoTiempo module missing → GREEN 6/6; e2e kioskos fails when sede is dropped, passes restored) | see T2 commit |
| T3 | S5: kiosk header sede · punto + heartbeat each minute; sede card kiosk counts | delegated (writer trigger a: parallel with T2) + parent: header identity lifted to `Kiosko` so 1c/1d result headers show it | done (RED kioskoConteo missing → GREEN 3/3; e2e heartbeat test fails with the call disabled) | see T3 commit |
| T4 | Docs (AGENTS.md data model + pending items, despliegue: IP reservation, ARR X-Forwarded-For without port) + e2e smoke + full checks | inline (parent owns shared docs) | done | see docs commit |

## Log

- L1 (2026-11-14, user): «si vamos con eso, a mi se me ocurrio que se pudiera configurar desde la app en cofiguraciones, i cogeriamos la ip y el numero de kiosko asociado y asi podriamos diferenciar y saber cuantos kioskos hay»
- L2 (2026-11-14, user, answering "¿qué pasa cuando alguien marca desde un equipo que todavía no está registrado?"): «Permitir y avisar»
- L4: T1 — migration `20261115005705_kioskos` is additive only (new `Kiosko` table, nullable `AttendanceLog.kioskoId`, FKs NO ACTION), applied with `migrate deploy`. `deviceId` keeps the source IP (`"sin-ip"` when the request has none). Tests use TEST-NET-2 IPs (198.51.100.x); 0 test kiosks left in the dev DB. The kiosk page still sends `deviceId` (ignored) until T3 removes it. Native review assessed `high` (migration + agent escalation item 1).
- L5 (2026-11-14, user, native review consent for T1): «Revisar este cambio» → granted. Lenses risk/resilience/reliability → approved and acknowledged (`gentle-ai.review-acknowledged/v1`). 8 non-blocking advisories: fixed now in f9e54b5 — kiosk identification failure no longer blocks marking (RED→GREEN), test cleanup limited to its own IPs; documented — unauthenticated kiosk row creation and X-Forwarded-For trust (deployment docs: IP reservation, ARR forwarding, validation step), number uniqueness check-then-write race (tolerated: single coordinator, plain error on the next save).
- L6: Seam check after T2+T3: vitest 67 files / 565 tests; tsc 0; lint clean; e2e kioskos+marcacion+instituciones 5/5; build OK; react-doctor --scope changed: no issues (its earlier `server-sequential-independent-await` on marcacion/route.ts fixed with Promise.all). Parent changes on top of writers: result screens 1c/1d show «SEDE · PUNTO» in place of the date when registered (mockup), unregistered row shows «—» instead of a duplicated «Sin registrar». Dev DB keeps only `::1` (this machine, legit kiosk).
- L7: Independent verifier (whole document, baseline main): S1–S5 PASS, invariants PASS (migration additive; hash of the 114 pre-existing logs unchanged; manual corrections keep `coordinacion`/null kiosk; identification failure never blocks), no blockers; DB counts restored, workspace clean. Advisories: IPv6 zone IDs were rejected → fixed (clientIp strips `%zone`, RED→GREEN); QR 400 message now «Falta el código del carnet» (follows S1); invalid QR still refreshes the kiosk (S2, trust documented); warning counts unregistered kiosks that have not marked yet (accepted). Native review: slice b52433d..HEAD assessed medium, `under_budget` (pending in slice).
- L3: Requirements for deployment: each kiosk needs a fixed/reserved IP (IT) and the proxy must forward `X-Forwarded-For` (nginx.conf already does; ARR does by default). Next listens on 127.0.0.1 only, so the header cannot be forged by bypassing the proxy.
