import {test, expect} from "@playwright/test";

test("ES/EN mantiene foco, ejercicio, fórmula y selección", async ({page}) => {
  const ruta = "/web/index.html?curso=demo-calculo#bloque/demo-calculo/demo-calc-transformaciones";
  await page.goto(ruta);
  const opcion = page.locator("#self-assess");
  await opcion.selectOption("reinforce");
  const titulo = await page.locator("#topic-title").textContent();
  const formula = page.locator("#parsons .katex annotation").first();
  await expect(formula).toBeAttached();
  const latex = await formula.textContent();
  const url = page.url();
  const elegir = page.locator("#idioma");
  await expect(elegir).toHaveAccessibleName("EN · English");
  await elegir.press("Enter");
  await expect(elegir).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await expect(page.locator("#register-attempt")).toHaveAccessibleName("Save attempt");
  await expect(opcion).toHaveValue("reinforce");
  await expect(page.locator("#topic-title")).toHaveText(titulo);
  await expect(formula).toHaveText(latex);
  expect(page.url()).toBe(url);
  const textos = await page.evaluate(() => {
    const {es,en} = idiomaUI.diccionarios;
    const campos = texto => texto.match(/\{\w+\}/g)?.sort() || [];
    const claves = dic => Object.fromEntries(Object.entries(dic).map(([k,v])=>[k,campos(v)]));
    return {es:claves(es),en:claves(en),n:idiomaUI.numero(1234.5),region:idiomaUI.region()};
  });
  expect(textos.es).toEqual(textos.en);
  expect(textos.n).toBe("1,234.5");
  expect(textos.region).toBe("en-US");
  await page.reload();
  await expect(page.locator("#register-attempt")).toHaveText("Save attempt");
  expect(await page.evaluate(()=>dateTime.resolvedOptions().locale)).toBe("en-US");
  await elegir.press("Enter");
  await expect(page.locator("#register-attempt")).toHaveText("Registrar intento");
  expect(await page.evaluate(()=>dateTime.resolvedOptions().locale)).toBe("es-PE");
});

test("idioma desconocido y almacenamiento bloqueado", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("biblioteca-idioma","xx");
    Storage.prototype.setItem = () => {throw Error("denegado")};
  });
  await page.route("**/api/contenido*", r => r.fulfill({status:503}));
  await page.goto("/");
  await expect(page.locator("#loading button")).toHaveText("Reintentar");
  await page.locator("#idioma").click();
  await expect(page.locator("#loading")).toContainText("Unable to open the library.");
  await expect(page.locator("#loading button")).toHaveText("Retry");
});
