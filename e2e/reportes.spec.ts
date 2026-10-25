import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

process.loadEnvFile(".env");

// Prueba de humo de solo lectura: no crea ni modifica datos (solo consulta con Prisma). Comprueba que cada
// reporte carga con el servidor real y que sus exportaciones devuelven un Excel.

test.use({ viewport: { width: 1366, height: 768 } });

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(process.env.SEED_ADMIN_EMAIL!);
  await page.locator('input[name="password"]').fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin/);
});

test("cada reporte tiene su ítem en el menú y carga", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Secciones" });
  const reportes = [
    { item: "Asistencia del día", heading: /Asistencia (de hoy|del día)/ },
    { item: "Cumplimiento de horas", heading: "Cumplimiento de horas" },
    { item: "Por institución y sede", heading: "Por institución y sede" },
    { item: "Constancias de horas", heading: "Constancias de horas" },
    { item: "Auditoría de correcciones", heading: "Auditoría de correcciones" },
  ];

  for (const { item, heading } of reportes) {
    await menu.getByRole("link", { name: item, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(menu.getByRole("link", { name: item, exact: true })).toHaveAttribute("aria-current", "page");
  }
});

test("las exportaciones de los reportes devuelven un Excel", async ({ page }) => {
  for (const url of ["/api/reportes/export", "/api/reportes/asistencia/export", "/api/reportes/consolidado/export", "/api/reportes/auditoria/export"]) {
    const response = await page.request.get(url);
    expect(response.status(), url).toBe(200);
    expect(response.headers()["content-type"], url).toContain(XLSX);
  }
});

test("la constancia de una persona carga y exporta", async ({ page }) => {
  await page.goto("/admin/reportes/constancias");
  const ver = page.getByRole("link", { name: "Ver constancia" }).first();
  test.skip((await ver.count()) === 0, "No hay personas registradas para abrir una constancia");

  await ver.click();
  await expect(page.getByRole("heading", { level: 1, name: /Constancia de horas de (práctica|voluntariado)/ })).toBeVisible();

  const userId = new URL(page.url()).pathname.split("/").pop();
  const response = await page.request.get(`/api/reportes/constancias/${userId}/export`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain(XLSX);
});

test("las constancias en lote piden un filtro y se abren desde «Imprimir todas»", async ({ page }) => {
  await page.goto("/admin/reportes/constancias/lote");
  await expect(page.getByRole("heading", { level: 1, name: "Constancias en lote" })).toBeVisible();
  await expect(page.getByText("Elige una institución o una sede para imprimir sus constancias.")).toBeVisible();

  await page.goto("/admin/reportes/constancias");
  await expect(page.getByRole("link", { name: /Imprimir todas/ })).toHaveCount(0);

  // Solo lectura: una institución con personas (y dentro del tope del lote) para filtrar por URL,
  // sin depender del desplegable, que puede no estar hidratado todavía.
  const prisma = new PrismaClient();
  const institucion = await prisma.institucion.findFirst({
    where: { usuarios: { some: {} } },
    orderBy: { id: "asc" },
    select: { id: true, _count: { select: { usuarios: true } } },
  });
  await prisma.$disconnect();
  test.skip(!institucion || institucion._count.usuarios > 300, "No hay una institución con personas para imprimir");

  await page.goto(`/admin/reportes/constancias?institucion=${institucion!.id}`);
  await page.getByRole("link", { name: /Imprimir todas/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Constancias en lote" })).toBeVisible();
  const documentos = page.getByRole("heading", { name: /Constancia de horas de (práctica|voluntariado)/ });
  await expect(documentos.first().or(page.getByText(/Son \d+ personas/))).toBeVisible();

  // En impresión: sin menú lateral, y cada constancia (menos la última) termina su hoja.
  const n = await documentos.count();
  if (n === 0) return;
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Secciones" })).toBeHidden();
  const cortes = await page.locator("article").evaluateAll((arts) => arts.map((a) => getComputedStyle(a).breakAfter));
  expect(cortes).toHaveLength(n);
  expect(cortes.slice(0, -1).every((c) => c === "page")).toBe(true);
  expect(cortes.at(-1)).not.toBe("page");
});
