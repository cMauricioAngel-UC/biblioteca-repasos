import { insertarFigura } from "./figura.mjs";
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

function leer(pdf, herramienta) {
  const args = herramienta === "pdfinfo" ? ["-"] : ["-","-"];
  return execFileSync(herramienta, args, {input:pdf,encoding:"utf8"}).replace(/\s+/g, " ");
}

for (const printBackground of [false,true]) {
  test("impresión A4 y teoría con fondos " + printBackground, async ({page}) => {
    for (const [url, fragmentos] of [
      ["/web/editorial/lamina.html?id=demo-hoja-funciones",
        ["Funciones, transformaciones y racionales","Criterio de la recta vertical",
         "Orden de las transformaciones","Agujeros y asíntotas","asíntota oblicua"]],
      ["/?curso=demo-calculo&tema=demo-calc-unicidad&estudio=1",
        ["Por qué cada entrada exige una salida única","La prueba geométrica en el plano","Muestra","Leyenda de prueba"]],
    ]) {
      await page.goto(url, {waitUntil:"networkidle"});
      if (!url.includes("lamina")) await insertarFigura(page);
      await page.emulateMedia({media:"print"});
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("#imprimir:visible, .pliego-cta:visible, .deslizadores:visible")).toHaveCount(0);
      const fuera = await page.locator("figure:visible, .grafica-impresa:visible").evaluateAll(figuras =>
        figuras.filter(f => f.clientWidth > f.parentElement.clientWidth + 2).length);
      expect(fuera).toBe(0);
      const pdf = await page.pdf({format:"A4",printBackground,preferCSSPageSize:true});
      const info = leer(pdf,"pdfinfo");
      expect(info).toContain("(A4)");
      if (url.includes("lamina")) expect(info).toMatch(/Pages: 1 /);
      const texto = leer(pdf,"pdftotext").toLowerCase();
      for (const fragmento of fragmentos) expect(texto).toContain(fragmento.toLowerCase());
    }
  });
}
