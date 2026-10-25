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

test("el rango de fechas aplica atajos o días sueltos y vuelve a «sin fechas»", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/reportes/constancias/lote");
  const periodo = page.getByRole("button", { name: "Período" });
  await expect(periodo).toContainText("Desde el inicio de cada persona");
  // «Aplicar» envía un formulario GET común: la página se recarga y un clic antes de hidratar se pierde.
  const abrir = () =>
    expect(async () => {
      await periodo.click();
      await expect(page.getByRole("dialog", { name: "Período" })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15000 });

  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const inicioMesPasado = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const finMesPasado = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const mes = `${MESES[inicioMesPasado.getMonth()]} ${inicioMesPasado.getFullYear()}`;

  // Atajo + Aplicar envía el formulario con desde/hasta.
  await abrir();
  await page.getByRole("button", { name: "Mes pasado" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(new RegExp(`desde=${iso(inicioMesPasado)}&hasta=${iso(finMesPasado)}`));
  // La URL cambia antes de que llegue la página nueva: se espera a que el período se vea aplicado.
  await expect(periodo).toContainText(`1 – ${finMesPasado.getDate()} ${mes}`);

  // Cancelar no cambia nada.
  await abrir();
  await page.getByRole("button", { name: "Hoy", exact: true }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(new RegExp(`desde=${iso(inicioMesPasado)}&hasta=${iso(finMesPasado)}`));

  // Un solo día cuenta como rango de un día.
  await abrir();
  await page.getByRole("button", { name: /, 15 de / }).first().click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(new RegExp(`desde=${iso(inicioMesPasado).slice(0, 8)}15&hasta=${iso(inicioMesPasado).slice(0, 8)}15`));
  await expect(periodo).toContainText(`15 ${mes}`);

  // «Desde el inicio de cada persona» quita las fechas.
  await abrir();
  await page.getByRole("button", { name: "Desde el inicio de cada persona" }).click();
  await expect(page).toHaveURL(/desde=&hasta=$/);
  await expect(periodo).toContainText("Desde el inicio de cada persona");
});
