import { expect, test } from "@playwright/test";

test("la página de marcación carga la cámara y muestra el estado del óvalo", async ({ page }) => {
  await page.goto("/marcacion");

  await expect(page.locator("video")).toBeVisible();
  await expect(page.getByTestId("kiosko")).toHaveAttribute(
    "data-guide-state",
    /esperando|detectando|listo/
  );
});

test("el kiosko avisa al servidor que está abierto al cargar", async ({ page }) => {
  // No se revisa la base: el equipo de desarrollo es en sí mismo un kiosko válido.
  const aviso = page.waitForRequest(
    (request) => request.method() === "POST" && new URL(request.url()).pathname === "/api/marcacion/kiosko"
  );
  await page.goto("/marcacion");

  const response = await (await aviso).response();
  expect(response?.ok()).toBe(true);
  const identidad = (await response?.json()) as { numero: unknown; sede: unknown };
  expect(identidad.numero === null || typeof identidad.numero === "number").toBe(true);
  expect(identidad.sede === null || typeof identidad.sede === "string").toBe(true);
});

test("el kiosko no muestra ningún control de administración", async ({ page }) => {
  await page.goto("/marcacion");

  // Se acota al kiosko: en desarrollo Next añade su propio botón de Dev Tools.
  const kiosko = page.getByTestId("kiosko");
  await expect(kiosko).toBeVisible();
  await expect(kiosko.getByRole("link")).toHaveCount(0);
  await expect(kiosko.getByRole("button")).toHaveCount(0);
});
