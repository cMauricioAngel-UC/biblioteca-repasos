import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {readFileSync, writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";

const catalogo = JSON.parse(readFileSync(new URL("../contenido/repasos.json",import.meta.url)));
const etiquetas = ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"];

test("recorrido de estudio y accesibilidad", async ({page,baseURL}, info) => {
  const {modo,idioma} = info.project.metadata;
  const en = idioma === "en";
  const errores = [], pendientes = [];
  page.on("pageerror", err => errores.push(err.message));
  await page.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.startsWith(baseURL) && !(modo === "pages" && url.includes("/api/"))) return r.continue();
    errores.push("Ruta no permitida");
    return r.abort();
  });
  await page.addInitScript(() => {
    const obtener = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(tipo,...args) {
      return tipo.includes("webgl") ? null : obtener.call(this,tipo,...args);
    };
  });
  async function verificar(ruta) {
    await expect(page.locator("html")).toHaveAttribute("lang",idioma);
    await page.evaluate(() => document.fonts.ready);
    const informe = await new AxeBuilder({page}).withTags(etiquetas).analyze();
    for (const {id,nodes} of informe.incomplete)
      pendientes.push({ruta,id,objetivos:nodes.map(n=>n.target)});
    expect.soft(informe.violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]),ruta).toEqual([]);
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),ruta).toBeLessThanOrEqual(2);
  }
  try {
    await page.goto("./");
    await expect(page.locator(".row[data-course=demo-calculo]")).toBeVisible();
    expect(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    if (en) await page.locator("#idioma").press("Enter");
    if (modo === "pages") await expect(page.locator("#aviso-demo")).toContainText(en ? "this browser" : "este navegador");
    await verificar("inicio");
    // Simular ampliación CSS. El zoom del navegador y el lector se revisan aparte.
    await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
    const curso = page.locator(".row[data-course=demo-calculo]");
    await curso.focus();
    await expect(curso).toBeFocused();
    await curso.press("Enter");
    await expect(page.locator("#course-resume")).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.zoom = ""; });
    await verificar("curso");
    for (const c of catalogo.collections) {
      for (const t of c.topics) {
        await page.goto("./?curso="+c.id+"&tema="+t.id+"&estudio=1");
        if (t.id === "demo-vec-escalar") await page.locator("[aria-controls=panel-guia]").click();
        await expect(page.locator(".katex:visible").first()).toBeVisible();
        await expect(page.locator("#tab-guia")).toHaveText(en ? "Theory" : "Teoría");
        await verificar(t.id);
      }
    }
    await page.goto("./?curso=demo-vectores");
    await expect(page.locator("#overview")).toBeVisible();
    await page.locator("#overview").press("Enter");
    const lienzo = page.locator('[data-mode="explore"]').first();
    await expect(lienzo.locator("canvas").first()).toBeVisible();
    await lienzo.press("ArrowRight");
    await expect(lienzo).toBeFocused();
    await verificar("mapa");
    await expect(page.locator(".volver")).toBeVisible();
    await page.locator(".volver").press("Enter");
    await expect(page.locator("#overview")).toBeFocused();

    await page.goto("web/editorial/lamina.html?id=demo-hoja-funciones");
    await expect(page.locator(".katex").first()).toBeVisible();
    await verificar("hoja");
    const pdf = await page.pdf({format:"A4",preferCSSPageSize:true});
    expect(execFileSync("pdfinfo",["-"],{input:pdf,encoding:"utf8"})).toMatch(/Pages:\s+1\b/);

    await page.goto("web/index.html?curso=demo-calculo#bloque/demo-calculo/demo-calc-transformaciones");
    await page.locator('#parsons [data-move="1"]').first().press("Enter");
    await expect(page.locator("#parsons [role=status]")).toContainText(en?"moved":"movido");
    await page.locator("#parsons").getByText(en?"Hint":"Pista",{exact:true}).press("Enter");
    await page.locator("#self-assess").selectOption("solved");
    await page.locator("#register-attempt").press("Enter");
    await expect(page.locator("#attempt-message")).toContainText(en?"prior help":"ayuda previa");
    await verificar("práctica");
    await page.goto("web/index.html#progreso");
    await page.reload();
    await expect(page.locator("#stat-solved")).toHaveText("1");
    expect(await page.evaluate(() => progress.topics["demo-calc-transformaciones"].attempts[0].helpEvents
      .some(h => h.phase === "before"))).toBe(true);
    await verificar("progreso");
    expect(errores).toEqual([]);
  } finally {
    console.log(info.project.name, "revisiones manuales por ruta y regla:", pendientes.length, pendientes.map(p=>p.ruta+"/"+p.id).join(" "));
    writeFileSync(info.outputPath("axe-incompletos.json"), JSON.stringify(pendientes,null,2));
    await info.attach("axe-incompletos",{body:JSON.stringify(pendientes),contentType:"application/json"});
  }
});
