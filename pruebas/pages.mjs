import {test, expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {readFileSync} from "node:fs";

const catalogo = JSON.parse(readFileSync(new URL("../_site/contenido/repasos.json", import.meta.url)));
const temas = catalogo.collections.flatMap(c => c.topics.map(t => [c.id, t.id, t.title]));
test.beforeEach(async ({page,baseURL}) => {
  const errores = [];
  page.on("pageerror", e => errores.push(e.message));
  page.on("console", m => { if (m.type() === "error") errores.push(m.text().slice(0,150)); });
  page.on("response", r => { if (r.status() >= 400) errores.push(r.url()); });
  await page.route(/^https?:/, route => {
    const url = route.request().url();
    if (url.startsWith(baseURL) && !url.includes("/api/")) return route.continue();
    errores.push(url);
    return route.abort();
  });
  page.fallos = errores;
});
test.afterEach(async ({page}) => expect(page.fallos).toEqual([]));

async function ancho(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
}

test("portada, curso, teoría, ayuda, intento y recarga", async ({page}) => {
  await page.goto("./");
  await expect(page.locator("body")).toContainText("Cálculo y Funciones");
  await ancho(page);
  const axe = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
  expect(axe.violations.map(v => [v.id,v.nodes[0].target])).toEqual([]);
  await page.goto("./?curso=demo-calculo");
  await expect(page.locator("#course-resume")).toHaveAttribute("href",/demo-calc-/);
  await page.goto("./?curso=demo-calculo&tema=demo-calc-transformaciones&estudio=1");
  await expect(page.locator(".katex").first()).toBeVisible();
  await page.goto("web/index.html?curso=demo-calculo#bloque/demo-calculo/demo-calc-transformaciones");
  await page.locator('#parsons [data-move="1"]').first().press("Enter");
  await expect(page.locator("#parsons [role=status]")).toContainText("movido");
  await page.locator("#parsons").getByText("Pista",{exact:true}).click();
  await page.locator("#self-assess").selectOption("solved");
  await page.locator("#register-attempt").click();
  await expect(page.locator("#attempt-message")).toContainText("ayuda previa");
  await ancho(page);
  await page.reload();
  await expect.poll(() => page.evaluate(() => progress.topics["demo-calc-transformaciones"]?.attempts.length)).toBe(1);
  await expect(page.locator("iframe:visible")).toHaveCount(0);
});

test("cinco temas por enlace directo y lámina", async ({page}) => {
  expect(temas).toHaveLength(5);
  for (const [curso,id] of temas) {
    await page.goto("./?curso=" + curso + "&tema=" + id + "&estudio=1");
    await expect(page.locator("article #titulo")).toBeVisible();
    if (id === "demo-vec-escalar") await page.locator("[aria-controls=panel-guia]").click();
    await expect(page.locator(".katex:visible").first()).toBeVisible();
    await ancho(page);
  }
  await page.reload();
  await expect(page.locator(".katex").first()).toBeVisible();
  await page.goto("web/editorial/lamina.html?id=demo-hoja-funciones");
  await expect(page.locator("body")).toContainText("Funciones, transformaciones y racionales");
  await expect(page.locator(".katex").first()).toBeVisible();
  await ancho(page);
});

test("mapa de solo lectura con teclado y regreso al curso", async ({page}) => {
  await page.goto("./?curso=demo-vectores&vista=mapa");
  const mapa = page.locator('[data-mode="explore"]').first();
  await expect(mapa.locator("canvas").first()).toBeVisible();
  await mapa.press("ArrowRight");
  await expect(mapa).toBeFocused();
  await expect(page.getByText("Anotar copia")).toHaveCount(0);
  await ancho(page);
  await page.getByText(/^← Vectores/).click();
  await expect(page).toHaveURL(/\?curso=demo-vectores$/);
});
