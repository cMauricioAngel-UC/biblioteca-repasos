import {test,expect} from "@playwright/test";

test("la ruta del README llega al ejercicio desde el inicio", async ({page},info) => {
  const en = info.project.name === "desktop";
  await page.goto("/");
  await expect(page.locator("#contenido")).toBeVisible();
  if (en) await page.locator("#idioma").click();
  const lista = page.locator("#show-list");
  if (await lista.isVisible()) await lista.click();
  await page.locator(".row[data-course=demo-calculo]").click();
  await page.locator(".row[data-topic=demo-calc-transformaciones]").click();
  await page.getByRole("link",{name:en ? "Open practice" : "Abrir práctica",exact:true}).click();
  await expect(page.locator("#parsons")).toBeVisible();
  await expect(page.locator("#register-attempt")).toHaveText(en ? "Save attempt" : "Registrar intento");
});
