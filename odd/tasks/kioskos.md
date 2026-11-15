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
| T2 | S4: Configuración › Kioskos (table, dialog, warning, server action, parser) | delegated (writer trigger a: parallel with T3, disjoint surfaces) | pending | |
| T3 | S5: kiosk header sede · punto + heartbeat each minute; sede card kiosk counts | delegated (writer trigger a: parallel with T2) | pending | |
| T4 | Docs (AGENTS.md data model + pending items, despliegue: IP reservation, ARR X-Forwarded-For without port) + e2e smoke + full checks | inline (parent owns shared docs) | pending | |

## Log

- L1 (2026-11-14, user): «si vamos con eso, a mi se me ocurrio que se pudiera configurar desde la app en cofiguraciones, i cogeriamos la ip y el numero de kiosko asociado y asi podriamos diferenciar y saber cuantos kioskos hay»
- L2 (2026-11-14, user, answering "¿qué pasa cuando alguien marca desde un equipo que todavía no está registrado?"): «Permitir y avisar»
- L4: T1 — migration `20261115005705_kioskos` is additive only (new `Kiosko` table, nullable `AttendanceLog.kioskoId`, FKs NO ACTION), applied with `migrate deploy`. `deviceId` keeps the source IP (`"sin-ip"` when the request has none). Tests use TEST-NET-2 IPs (198.51.100.x); 0 test kiosks left in the dev DB. The kiosk page still sends `deviceId` (ignored) until T3 removes it. Native review assessed `high` (migration + agent escalation item 1).
- L3: Requirements for deployment: each kiosk needs a fixed/reserved IP (IT) and the proxy must forward `X-Forwarded-For` (nginx.conf already does; ARR does by default). Next listens on 127.0.0.1 only, so the header cannot be forged by bypassing the proxy.
