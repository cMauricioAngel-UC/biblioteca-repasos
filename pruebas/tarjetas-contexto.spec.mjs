import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const screenshotDir = process.env.H1_SCREENSHOT_DIR || "";
async function snap(page, name) {
  if (!screenshotDir) return;
  fs.mkdirSync(screenshotDir, { recursive: true });
  await page.screenshot({ path: path.join(screenshotDir, name), fullPage: true });
}

test.describe("Repasar desde el contexto (H1)", () => {
  test("demo-vec-componentes: crear tarjeta con ayuda, repasar por teclado, volver a teoría y exportar Anki", async ({ page }, info) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    // 1. Abrir explicación de demo-vec-componentes
    await page.goto("/?curso=demo-vectores&tema=demo-vec-componentes&estudio=1");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#study-create-card")).toBeVisible();

    // 2. Abrir compositor desde teoría y verificar vista previa KaTeX
    const tag = info.project.name;
    const pregunta = `¿Cómo se calcula la norma de $(4, 3)$ [${tag}]?`;
    await page.locator("#study-create-card").click();
    const dlg = page.locator("#card-dialog");
    await expect(dlg).toBeVisible();
    await page.locator("#card-front-input").fill(pregunta);
    await page.locator("#card-back-input").fill("Con $\\sqrt{4^2 + 3^2} = 5$.");
    await expect(page.locator("#card-preview-back .katex")).toBeVisible();
    await snap(page, `h1-composer-${tag}.png`);

    // 3. Guardar tarjeta y confirmar enlace a repaso
    await page.locator("#card-dialog-save").click();
    await expect(page.locator("#card-dialog-status")).toContainText("guardada");
    await expect(page.locator("#card-dialog-review-link")).toBeVisible();

    // 4. Ir a la sesión de repaso desde el enlace contextual
    await page.locator("#card-dialog-review-link").click();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#cards-title")).toBeVisible();
    await expect(page.locator("#stat-solved")).toHaveText("0");
    await expect(page.locator("#card-stage-front .katex")).toBeVisible();

    // 5. Revelar respuesta con teclado (Espacio)
    const stage = page.locator("#card-review-stage");
    await stage.focus();
    await stage.press("Space");
    await expect(page.locator("#card-stage-answer")).toBeVisible();
    await expect(page.locator("#card-stage-answer .katex")).toBeVisible();
    await snap(page, `h1-review-${tag}.png`);

    // 6. Axe WCAG 2.2 AA y cero overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);

    // 7. Exportar en perfil Anki y verificar formato compatible
    const exported = await page.evaluate(async (frontText) => {
      const list = await (await fetch("/api/tarjetas")).json();
      const card = list.cards.find((c) => c.front === frontText);
      const r = await fetch("/api/tarjetas/exportar?formato=anki&id=" + encodeURIComponent(card.id));
      return { status: r.status, text: await r.text(), cardId: card.id };
    }, pregunta);
    expect(exported.status).toBe(200);
    expect(exported.text.startsWith("#separator:tab\n#html:false\n")).toBe(true);
    expect(exported.text).toContain(`[${tag}]`);

    // 8. Volver a la explicación original desde la tarjeta
    await page.locator('.card-context-links a').first().click();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/tema=demo-vec-componentes/);

    // Limpiar la tarjeta creada para aislar el servidor temporal compartido
    await page.evaluate(async (id) => {
      await fetch("/api/tarjetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
    }, exported.cardId);

    expect(errors).toEqual([]);
  });

  test("demo-calc-unicidad (variantes): error con ayuda no suma dominio y salta a otra variante", async ({ page }, info) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    // 1. Abrir práctica con variantes
    await page.goto("/web/index.html?curso=demo-calculo#bloque/demo-calculo/demo-calc-unicidad");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#variant-tabs")).toBeVisible();

    // 2. Registrar intento Por reforzar con causa y regla preventiva
    await page.locator("#self-assess").selectOption("reinforce");
    await page.locator("#error-cause").selectOption("concepto");
    await page.locator("#failed-step").fill(`Admití dos salidas [${info.project.name}]`);
    await page.locator("#prevention-rule").fill("Toda entrada $x$ admite exactamente una salida $y$.");
    await page.locator("#register-attempt").click();
    await expect(page.locator("#attempt-create-card")).toBeVisible();

    // 3. Crear tarjeta desde el error registrado
    await page.locator("#attempt-create-card").click();
    await expect(page.locator("#card-dialog-help-notice")).toBeVisible();
    await page.locator("#card-dialog-save").click();
    await expect(page.locator("#card-dialog-status")).toContainText("guardada");

    // 4. Ir a sesión de repaso y confirmar que NO se marcó como resuelto
    await page.locator("#card-dialog-review-link").click();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#stat-solved")).toHaveText("0");
    await expect(page.locator("#card-review-stage .card-stage-badge")).toContainText("Creada con ayuda");

    // 5. Revelar por botón y valorar con evidencia con pista -> no suma dominio
    await page.locator("#card-reveal-btn").click();
    await page.locator("#card-evidence-select").selectOption("with_hint");
    await page.locator('.card-rating-btn[data-rating="good"]').click();
    await expect(page.locator("#cards-status")).toContainText("sin sumar dominio autónomo");
    await expect(page.locator("#card-list .card-list-meta").first()).toContainText("Sin dominio autónomo aún");

    // 6. Usar "Practicar otra variante" y comprobar salto a variante distinta
    await page.locator('#card-list .card-list-actions a', { hasText: "Practicar otra variante" }).first().click();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/variante=v2-practica/);
    await expect(page.locator('#variant-tabs [data-variant="v2-practica"]')).toHaveAttribute("aria-selected", "true");

    expect(errors).toEqual([]);
  });
});
