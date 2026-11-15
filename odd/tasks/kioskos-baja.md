# Dar de baja kioskos

Objective: coordinación can retire a kiosk that no longer exists (replaced or removed PC) so it stops counting and its number can be reused.
Branch: `feature/kioskos-baja` · Delivery: ask-on-risk · Runner: `pnpm test` (vitest) + `pnpm exec tsc --noEmit` + `pnpm lint` + `pnpm build` + Playwright `e2e/kioskos.spec.ts` + react-doctor.

## Specs

S1 — Dar de baja. User (answering the pending item «Dar de baja kioskos que ya no existen (hoy un kiosko reemplazado queda «sin conexión» con su número; no hay forma de liberarlo)»): «siii lo veo necesario». In Configuración › Kioskos every kiosk (registered or not) has a «Dar de baja» action with a confirmation dialog. A kiosk dado de baja: leaves the main table, the «N kioskos · M en línea» count, the unregistered warning and the sede card counts; its number becomes free for another kiosk. The row is never deleted (attendance logs reference it): `Kiosko.dadoDeBajaEn` (nullable DateTime) is set.
- Decision (assistant's call, stated to the user): kiosks dados de baja are listed below the table in a compact «Dados de baja» list (number or «Sin registrar», IP, date of baja), read-only.

S2 — Reaparición. Decision (assistant's call, stated to the user): if a request arrives from the IP of a kiosk dado de baja (heartbeat or a mark), the kiosk comes back as a new «sin registrar»: `dadoDeBajaEn`, `numero` and `sedeId` are cleared and `detectadoEn` is reset; marking is never blocked.

Anti-goals: no deletion of kiosk rows; attendance logs untouched; no change to how IPs are read; unregistered kiosks still mark (S3 of `odd/tasks/kioskos.md`).

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1 S2: migration `Kiosko.dadoDeBajaEn`, kioskoService (darDeBaja, reaparición in identificarKiosko, exclusions in listKioskos / guardarKiosko uniqueness / conteoKioskosPorSede), action + UI + tests + e2e + AGENTS.md | delegated (writer trigger b: long-session context backstop of the parent) · Risk item 1 (migration) | done (RED 8 failed `darDeBajaKiosko is not a function` → GREEN 21/21; full suite 575/575; tsc, lint, build OK; e2e 5/5 on a fresh `next start` — the user's running `pnpm dev` holds the old Prisma client; react-doctor: only the documented kiosk `no-fetch-in-effect`) | see T1 commit |

## Log

- L1 (2026-11-14, user): «siii lo veo necesario» (to the pending item «Dar de baja kioskos que ya no existen»).
- L2: Writer choices: a kiosk dado de baja keeps its number on the row (shown in «Dados de baja», free for others, cleared only on reappearance); baja and reappearance use conditional `updateMany` so concurrent requests are safe. Parent spot check: kioskoService + marcación routes 37/37; migration = one `ALTER TABLE … ADD [dadoDeBajaEn] DATETIME2`.
- L3 (2026-11-14, user, native review consent): «Revisar este cambio» → granted; lenses risk/reliability → approved and acknowledged. Advisories fixed in f297a38 (RED→GREEN): guardarKiosko writes conditionally so a concurrent baja is never re-registered; the baja dialog warns when the kiosk is en línea (its next heartbeat would bring it back as sin registrar). Remaining advisory: the action has no direct unit test (covered by e2e).
- L4: Independent verifier: S1, S2 and all invariants PASS, no blockers (logs hash unchanged n=117, no app code deletes kiosk rows, concurrent reappearance leaves one row, migration additive). DB counts restored.
