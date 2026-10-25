import { expect, type Page, test } from "@playwright/test";
import { elegir } from "./helpers/controles";

process.loadEnvFile(".env");

// Solo interactúa con los controles: no guarda nada en la base de datos.
test.use({ viewport: { width: 1366, height: 768 } });

async function entrar(page: Page) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(process.env.SEED_ADMIN_EMAIL!);
  await page.locator('input[name="password"]').fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin/);
}

const hoyIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

test("el selector de hora sube de 1 en 1, acepta lo escrito y envía HH:mm", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/usuarios/nuevo");
  const enviado = page.locator('input[name="horaInicio"]');
  const campo = page.locator("#horaInicio");

  await page.getByRole("button", { name: "Elegir hora de inicio" }).click();
  await page.getByRole("button", { name: "Subir minuto" }).click();
  await expect(enviado).toHaveValue("08:01");
  await page.getByRole("button", { name: "Subir hora" }).click();
  await expect(enviado).toHaveValue("09:01");

  // Escribir el minuto y pasar de 59 a 00 sube la hora.
  await page.getByRole("textbox", { name: "Minuto" }).fill("59");
  await expect(enviado).toHaveValue("09:59");
  await page.getByRole("button", { name: "Subir minuto" }).click();
  await expect(enviado).toHaveValue("10:00");
  await page.getByRole("button", { name: "p. m." }).click();
  await expect(enviado).toHaveValue("22:00");

  // Mantener presionado sigue avanzando.
  await page.getByRole("button", { name: "Subir minuto" }).hover();
  await page.mouse.down();
  await expect.poll(async () => Number((await enviado.inputValue()).split(":")[1]), { timeout: 5000 }).toBeGreaterThan(3);
  await page.mouse.up();

  await page.getByRole("button", { name: "Listo" }).click();
  await campo.fill("8:07");
  await campo.press("Tab");
  await expect(enviado).toHaveValue("08:07");
  await expect(campo).toHaveValue("8:07 a. m.");

  // Lo que no es una hora vuelve a la anterior.
  await campo.fill("25:99");
  await campo.press("Tab");
  await expect(enviado).toHaveValue("08:07");
});

test("la fecha se escribe o se elige en el calendario", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/usuarios/nuevo");
  const enviado = page.locator('input[name="fechaInicio"]');
  const campo = page.locator("#fechaInicio");

  await campo.fill("5/10/2026");
  await campo.press("Tab");
  await expect(enviado).toHaveValue("2026-10-05");
  await expect(campo).toHaveValue("Lun 5 oct 2026");

  await page.getByRole("button", { name: "Abrir calendario" }).click();
  await expect(page.getByText("Octubre 2026")).toBeVisible();
  await page.getByRole("button", { name: /12 de octubre/ }).click();
  await expect(enviado).toHaveValue("2026-10-12");

  // Volver a tocar el día elegido lo deja igual y cierra el calendario.
  await page.getByRole("button", { name: "Abrir calendario" }).click();
  await page.getByRole("button", { name: /12 de octubre/ }).click();
  await expect(enviado).toHaveValue("2026-10-12");
  await expect(page.getByText("Octubre 2026")).toHaveCount(0);

  await page.getByRole("button", { name: "Abrir calendario" }).click();
  await page.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(enviado).toHaveValue(hoyIso());

  await page.getByRole("button", { name: "Abrir calendario" }).click();
  await page.getByRole("button", { name: "Borrar" }).click();
  await expect(enviado).toHaveValue("");
});

test("los filtros aplicados se ven como chips y se quitan todos juntos", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/usuarios");
  await expect(page.getByText("Filtrando por")).toHaveCount(0);

  await elegir(page, page.getByRole("combobox", { name: "Estado" }), "Activo");
  await expect(page).toHaveURL(/estado=activo/);
  await expect(page.getByText("Filtrando por")).toBeVisible();
  await expect(page.getByRole("link", { name: "Quitar filtro Estado: Activo" })).toBeVisible();

  await page.getByRole("link", { name: "Quitar todos" }).click();
  await expect(page).not.toHaveURL(/estado=/);
  await expect(page.getByText("Filtrando por")).toHaveCount(0);
});
