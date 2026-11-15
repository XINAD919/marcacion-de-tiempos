import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { elegir } from "./helpers/controles";

process.loadEnvFile(".env");

// TEST-NET-2 (RFC 5737): nunca es la IP de un kiosko real.
const IP = "198.51.100.60";
const NUMERO = 960;
const SEDE = `Sede E2E ${Date.now()}`;

test.use({ viewport: { width: 1366, height: 768 } });

const prisma = new PrismaClient();

test.afterAll(async () => {
  // Solo la fila de esta prueba; el kiosko va antes que la sede (FK).
  await prisma.kiosko.deleteMany({ where: { ip: IP } });
  await prisma.sede.deleteMany({ where: { nombre: SEDE } });
  await prisma.$disconnect();
});

test("registra un kiosko detectado desde Configuración", async ({ page }) => {
  test.setTimeout(120000);

  await prisma.sede.create({ data: { nombre: SEDE } });
  // Recién detectado y sin registrar, como lo deja la pantalla de marcación.
  const ahora = new Date();
  await prisma.kiosko.upsert({
    where: { ip: IP },
    create: { ip: IP, detectadoEn: ahora, ultimaActividad: ahora },
    update: { numero: null, sedeId: null, ultimaActividad: ahora, dadoDeBajaEn: null },
  });

  await page.goto("/login");
  await page.locator('input[name="email"]').fill(process.env.SEED_ADMIN_EMAIL!);
  await page.locator('input[name="password"]').fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin/);
  await page.goto("/admin/configuracion");

  const seccion = page.getByRole("region", { name: "Kioskos" });
  // S3: permitir y avisar.
  await expect(seccion.getByRole("status")).toContainText(/sin registrar\. Pueden? marcar/);

  const fila = seccion.getByRole("row").filter({ hasText: IP });
  await expect(fila.getByText("Sin registrar", { exact: true }).first()).toBeVisible();
  await expect(fila).toContainText("En línea");
  await expect(fila).toContainText("hace un momento");

  // Número inválido: el error queda en el campo y lo escrito no se pierde.
  await fila.getByRole("button", { name: `Registrar kiosko ${IP}` }).click();
  await expect(page.getByRole("dialog")).toContainText(IP);
  await page.locator("#kiosko-numero").fill("0");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Escribe un número entero entre 1 y 999.")).toBeVisible();
  await expect(page.locator("#kiosko-numero")).toHaveValue("0");

  await page.locator("#kiosko-numero").fill(String(NUMERO));
  await elegir(page, page.locator("#kiosko-sede"), SEDE);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Kiosko guardado.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();

  await expect(fila).toContainText(`Kiosko ${NUMERO}`);
  await expect(fila).toContainText(SEDE);
  await expect(fila.getByText("Sin registrar", { exact: true })).toHaveCount(0);
  await expect(fila.getByRole("button", { name: `Editar Kiosko ${NUMERO}` })).toBeVisible();

  const guardado = await prisma.kiosko.findUnique({ where: { ip: IP }, include: { sede: true } });
  expect(guardado?.numero).toBe(NUMERO);
  expect(guardado?.sede?.nombre).toBe(SEDE);

  // Dar de baja: sale de la tabla y queda en «Dados de baja», sin borrar la fila.
  await fila.getByRole("button", { name: `Dar de baja Kiosko ${NUMERO}` }).click();
  const confirmacion = page.getByRole("dialog");
  await expect(confirmacion).toContainText("Deja de contar y su número queda libre.");
  await confirmacion.getByRole("button", { name: "Dar de baja" }).click();
  await expect(page.getByText("Kiosko dado de baja.")).toBeVisible();
  await expect(confirmacion).toBeHidden();

  await expect(seccion.getByRole("row").filter({ hasText: IP })).toHaveCount(0);
  const dadosDeBaja = seccion.getByRole("list", { name: "Dados de baja" });
  const item = dadosDeBaja.getByRole("listitem").filter({ hasText: IP });
  await expect(item).toContainText(`Kiosko ${NUMERO}`);
  await expect(item).toContainText("Dado de baja el");

  const retirado = await prisma.kiosko.findUnique({ where: { ip: IP } });
  expect(retirado?.dadoDeBajaEn).not.toBeNull();
  expect(retirado?.numero).toBe(NUMERO);
});
