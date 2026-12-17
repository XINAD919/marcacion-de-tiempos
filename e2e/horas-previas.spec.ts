import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { hashPassword } from "../src/lib/server/passwords";

process.loadEnvFile(".env");

// Crea su propio admin y un voluntario con cédula propia, y los borra al final, falle o no la prueba.
// Admin propio: la prueba no depende de que la contraseña del admin del seed siga igual.
const SUFIJO = `previas ${Date.now()}`;
const CEDULA = `9801${String(Date.now()).slice(-6)}`;
const ADMIN = { email: `e2e-previas-${Date.now()}@test.local`, password: `Previas-${Date.now()}` };

test.use({ viewport: { width: 1366, height: 768 } });

test.beforeAll(async () => {
  const prisma = new PrismaClient();
  await prisma.admin.create({
    data: { email: ADMIN.email, nombre: "Admin E2E Previas", passwordHash: await hashPassword(ADMIN.password) },
  });
  await prisma.$disconnect();
});

test.afterAll(async () => {
  const prisma = new PrismaClient();
  await prisma.user.deleteMany({ where: { cedula: CEDULA } });
  await prisma.admin.deleteMany({ where: { email: ADMIN.email } });
  await prisma.$disconnect();
});

test("el interruptor de horas previas muestra el campo, guarda las horas y se suman en el perfil", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(ADMIN.email);
  await page.locator('input[name="password"]').fill(ADMIN.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin/);

  await page.goto("/admin/usuarios/nuevo");
  await page.getByText("Voluntario natural", { exact: true }).click();
  await page.locator("#nombre").fill(`Voluntario ${SUFIJO}`);
  await page.locator("#cedula").fill(CEDULA);
  await page.locator("#horaInicio").fill("8:00");
  await page.locator("#horaInicio").press("Tab");
  await page.locator("#horaFin").fill("12:00");
  await page.locator("#horaFin").press("Tab");

  // Apagado no hay campo; encendido aparece y es obligatorio.
  const interruptor = page.getByRole("switch", { name: /Tiene horas registradas antes de la app/ });
  await expect(page.locator("#horasPrevias")).toHaveCount(0);
  await interruptor.click();
  await expect(interruptor).toBeChecked();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Escribe cuántas horas tenía")).toBeVisible();

  await page.locator("#horasPrevias").fill("126,5");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Usuario guardado", { exact: true })).toBeVisible();
  await page.waitForURL(/\/admin\/usuarios$/);

  const prisma = new PrismaClient();
  const usuario = await prisma.user.findFirstOrThrow({ where: { cedula: CEDULA } });
  expect(usuario.minutosPrevios).toBe(126 * 60 + 30);
  expect(usuario.minutosPreviosEditadoPorId).not.toBeNull();

  // Al editar vuelve encendido, con lo guardado y la última modificación.
  await page.goto(`/admin/usuarios/${usuario.id}/editar`);
  await expect(page.getByRole("switch", { name: /Tiene horas registradas antes de la app/ })).toBeChecked();
  await expect(page.locator("#horasPrevias")).toHaveValue("126:30");
  await expect(page.getByText(/Última modificación: .+, por Admin E2E Previas\./)).toBeVisible();

  // El perfil las suma al acumulado y lo dice.
  await page.goto(`/admin/usuarios/${usuario.id}`);
  await expect(page.getByText("126,5 h", { exact: true })).toBeVisible();
  await expect(page.getByText("Incluye 126,5 h registradas antes de la app.")).toBeVisible();

  // Apagarlo deja 0 aunque el campo tuviera algo.
  await page.goto(`/admin/usuarios/${usuario.id}/editar`);
  await page.getByRole("switch", { name: /Tiene horas registradas antes de la app/ }).click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Usuario guardado", { exact: true })).toBeVisible();
  const apagado = await prisma.user.findFirstOrThrow({ where: { cedula: CEDULA } });
  expect(apagado.minutosPrevios).toBe(0);
  await prisma.$disconnect();
});
