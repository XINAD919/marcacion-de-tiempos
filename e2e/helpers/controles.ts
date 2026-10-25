import type { Locator, Page } from "@playwright/test";

/** Abre un desplegable de la app (`Select`) y elige la opción por su texto. */
export async function elegir(page: Page, trigger: Locator, opcion: string): Promise<void> {
  await trigger.click();
  await page.getByRole("option", { name: opcion, exact: true }).click();
}
