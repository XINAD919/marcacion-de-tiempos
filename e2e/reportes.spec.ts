import { expect, test } from "@playwright/test";

process.loadEnvFile(".env");

// Prueba de humo de solo lectura: no crea ni modifica datos. Comprueba que cada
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
