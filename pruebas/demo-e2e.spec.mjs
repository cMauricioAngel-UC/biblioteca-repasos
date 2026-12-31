import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Biblioteca de repasos OSS demo", () => {
  test("home hub renders demo courses without errors or mobile overflow", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText("Cálculo y Funciones");
    await expect(page.locator("body")).toContainText("Vectores en ℝ²");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, "horizontal overflow detected").toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test("course hub, continuous theory, KaTeX, and interactive graph", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/?curso=demo-calculo&tema=demo-calc-unicidad&estudio=1");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText("Unicidad y criterio de la recta vertical");
    await expect(page.locator(".katex").first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, "horizontal overflow on theory view").toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test("practice split-pane supports variants, progressive aids, and Parsons", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/web/index.html?curso=demo-calculo#bloque/demo-calculo/demo-calc-transformaciones");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText("Transformaciones en el plano");
    await expect(page.locator("body")).toContainText("Secuencia de transformación por puntos");
    await expect(page.locator(".katex").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("printable A4 cheatsheet renders cleanly with KaTeX", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/web/editorial/lamina.html?id=demo-hoja-funciones");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText("Funciones, transformaciones y racionales");
    await expect(page.locator(".katex").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("vectores demo course and Excalidraw map route load cleanly", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/?curso=demo-vectores&tema=demo-vec-escalar&estudio=1");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText("Producto escalar");
    expect(errors).toEqual([]);
  });

  test("no critical or serious accessibility violations on main views", async ({ page }) => {
    for (const url of ["/", "/web/editorial/lamina.html?id=demo-hoja-funciones"]) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      const blocking = results.violations.filter((v) =>
        v.impact === "critical" || v.impact === "serious"
      );
      expect(
        blocking,
        `a11y violations on ${url}: ${blocking.map((v) => `${v.id} (${v.impact})`).join(", ")}`
      ).toEqual([]);
    }
  });
});

test("un tema nuevo usa el perfil automático sin escena privada", async ({page}) => {
  await page.goto("/");
  const perfil = await page.evaluate(async () => {
    const { ESCENAS, obtenerEscena } = await import("/web/editorial/escenas/index.js");
    const { resolverPerfilCurso } = await import("/web/editorial/escenas/perfiles.js");
    return [Object.keys(ESCENAS), obtenerEscena({id:"tema-nuevo"}), resolverPerfilCurso({id:"nuevo"}).id];
  });
  expect(perfil).toEqual([[], null, "plano"]);
});

test("transformaciones comparte puntos entre gráfica y tabla", async ({page}) => {
  const errores = [];
  page.on("console", msg => { if (msg.type() === "error") errores.push(msg.text()); });
  page.on("pageerror", error => errores.push(error.message));
  await page.goto("/?curso=demo-calculo&tema=demo-calc-transformaciones&estudio=1");
  await expect(page.locator("svg .transformada").first()).toBeVisible();
  await page.locator(".etapas button").filter({hasText: "Vertical"}).first().click();
  const k = page.getByRole("slider", {name: "Traslado vertical k"}).first();
  await expect(k).toHaveValue("1");
  await k.press("End");
  await expect(k).toHaveValue("4");
  await page.getByRole("tab", {name: "Tabla", exact:true}).first().click();
  const tabla = page.locator('[role="tabpanel"]:visible table').first();
  await expect(tabla.locator("tbody tr")).toHaveCount(3);
  await expect(tabla.locator("annotation").last()).toContainText("0;\\,6");
  await expect(page.getByText("Reintentar")).toHaveCount(0);
  expect(errores).toEqual([]);
});

test("componentes conserva notación, término y entrada a práctica", async ({page}) => {
  await page.goto("/?curso=demo-vectores&tema=demo-vec-componentes&estudio=1");
  const texto = page.locator("#concepto");
  await expect(texto.locator("dfn")).toHaveText("norma");
  await expect(texto.locator(".katex").first()).toBeVisible();
  await expect(texto.locator("annotation").nth(2)).toContainText("(4,3)");
  await expect(texto.locator("annotation").last()).toContainText("=5");
  await expect(texto).not.toContainText(/\$|\[\[/);
  await page.locator("#avanzar").click();
  await expect(page.locator("#panel-practica")).toBeVisible({timeout: 3500});
  await page.goto("/?curso=demo-vectores&tema=demo-vec-escalar&estudio=1");
  await expect(page.locator("body")).toContainText("Signo del producto escalar");
  await expect(page.locator("body")).toContainText("qué ángulo forman");
  await expect(page.locator("body")).toContainText("Mapa");
});

test("práctica y progreso solo piden diagramas declarados", async ({page}) => {
  const fallos = [];
  const context = page.context();
  context.on("requestfailed", r => fallos.push([r.url(), r.failure().errorText]));
  context.on("response", r => { if (r.status() >= 400) fallos.push(r.url()); });
  // Aislar cada navegación evita que la siguiente cancele recursos aún en vuelo.
  await Promise.all(["demo-calculo#bloque/demo-calculo/demo-calc-transformaciones",
    "demo-calculo#progreso", "demo-vectores#bloque/demo-vectores/demo-vec-componentes"].map(async ruta => {
    const vista = ruta.startsWith("demo-vectores") ? page : await context.newPage();
    const archivo = ruta.endsWith("#progreso") ? vista.waitForResponse("**/api/archivo") : null;
    await vista.goto("/web/index.html?curso=" + ruta, {waitUntil:"networkidle"});
    if (archivo) await (await archivo).finished();
  }));
  expect(fallos).toEqual([]);
  const imagen = page.locator("#topic-diagram");
  await expect(imagen).toHaveAttribute("alt", /Vector v/);
  await expect(imagen).toHaveJSProperty("complete", true);
  expect(await imagen.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
});

test("la lectura mantiene contraste AA y foco visible", async ({page}) => {
  await page.goto("/?curso=demo-calculo&tema=demo-calc-unicidad&estudio=1");
  const panel = page.locator(".pliego-matriz-panel");
  await expect(panel.locator("p")).toHaveCount(2);
  const boton = page.getByRole("button", {name:"Acercar detalle"}).first();
  await page.keyboard.press("Tab");
  await boton.focus();
  expect(await boton.evaluate(el => el.matches(":focus-visible") &&
    getComputedStyle(el).outlineStyle !== "none")).toBe(true);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
  expect(results.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
});

test("el marco SVG conserva tinta, trama y leyenda al imprimir", async ({page}) => {
  await page.goto("/?curso=demo-calculo&tema=demo-calc-unicidad&estudio=1");
  const ficha = page.locator(".ficha[data-pliego-perfil]").first();
  await ficha.evaluate(el => el.insertAdjacentHTML("beforeend", `
    <figure id="ensayo" class="pliego-svg-marco">
      <svg viewBox="0 0 400 110">
        <defs><pattern id="rayado" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0L8 8" stroke="black"/></pattern></defs>
        <rect width="400" height="110" fill="white"/>
        <rect width="80" height="60" fill="teal"/>
        <rect x="90" width="80" height="60" fill="url(#rayado)"/>
        <text x="5" y="90">Muestra</text>
      </svg><figcaption>Leyenda de prueba</figcaption>
    </figure>`));
  const figura = page.locator("#ensayo");
  const antes = await figura.boundingBox();
  await page.emulateMedia({media:"print"});
  const estilos = await figura.evaluate(el => {
    const svg = el.querySelector("svg");
    return [svg.clientWidth <= el.clientWidth && svg.clientWidth <= 447,
      ...Array.from(svg.querySelectorAll("rect"), r => getComputedStyle(r).fill),
      getComputedStyle(svg.querySelector("text")).stroke];
  });
  expect(estilos).toEqual([true, "rgb(255, 255, 255)", "rgb(0, 128, 128)", expect.stringContaining("#rayado"), "none"]);
  await expect(figura.locator("figcaption")).toBeVisible();
  await expect(page.locator(".pliego-cta:visible")).toHaveCount(0);
  await page.emulateMedia({media:"screen"});
  expect((await figura.boundingBox()).width).toBe(antes.width);
});
