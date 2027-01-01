import {test, expect} from "@playwright/test";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createInterface} from "node:readline";
import {writeFileSync} from "node:fs";

test("una nota local abre teoría y práctica sin importar el perfil", async ({page}, info) => {
  writeFileSync(info.outputPath("libros.json"),
    JSON.stringify([{id:"ejemplo", titulo:"Ejemplo", archivo:"ejemplo"}]));
  const proceso = spawn("python3", ["pruebas/servidor_temporal.py", "--sin-abrir",
    "--nota", "pruebas/ejemplos/doble.md"], {
    env: {...process.env, BIBLIOTECA_DATOS: info.outputDir},
    stdio: ["ignore", "pipe", "ignore"],
  });
  const cerrado = once(proceso, "close");
  try {
    const lineas = createInterface({input: proceso.stdout})[Symbol.asyncIterator]();
    await lineas.next(); // Aviso sobre la sesión temporal.
    const {value: url} = await lineas.next();
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
    const origen = new URL(url).origin;
    const fallos = [];
    page.on("pageerror", e => fallos.push(e.message));
    await page.route(/^https?:/, route => {
      if (new URL(route.request().url()).origin === origen) return route.continue();
      fallos.push("Solicitud externa");
      return route.abort();
    });
    const api = async ruta => (await page.request.get(origen + "/api/" + ruta)).json();
    expect((await api("libros")).libros).toEqual([]);
    expect((await api("estado")).database).toBe(":memory:");
    expect((await api("contenido")).collections.map(c => c.id)).toEqual(["vista-previa"]);
    expect((await api("progreso")).topics).toEqual({});
    await page.goto(url);
    await expect(page.locator("article #titulo")).toHaveText("El doble");
    await expect(page.getByText(/El doble de un valor se obtiene/).first()).toBeVisible();
    await expect(page.locator(".katex:visible").first()).toBeVisible();
    await page.getByRole("link", {name:"Ir a práctica", exact:true}).first().click();
    await expect(page.locator("#topic-prompt")).toContainText("tres lápices");
    await page.locator("#draft").fill("6 lápices");
    await page.locator("#self-assess").selectOption("solved");
    await page.locator("#register-attempt").click();
    await page.locator("#review-solution").click();
    await expect(page.locator("#topic-solution")).toContainText("Hay seis lápices");
    await page.reload();
    expect((await api("progreso")).topics.doble.attempts).toMatchObject([{answer:"6 lápices",status:"solved"}]);
    expect(fallos).toEqual([]);
  } finally {
    proceso.kill("SIGINT");
    await cerrado;
  }
});
