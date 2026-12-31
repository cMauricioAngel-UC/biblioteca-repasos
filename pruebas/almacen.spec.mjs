import {test, expect} from "@playwright/test";

test("progreso estático aislado, idempotente y tolerante a fallos", async ({page}) => {
  await page.route("**/aislado/", route => route.fulfill({contentType:"text/html",
    body:'<html data-demo="/aislado/"><script src="/web/compartido/transporte.js"></script><script src="/web/compartido/idioma.js"></script><body></body></html>'}));
  await page.route("**/aislado/contenido/repasos.json", route => route.fulfill({json:{
    collections:[{id:"c", topics:[{id:"a"}]}]}}));
  const probar = () => page.evaluate(async () => {
    await solicitarDatos("/api/contenido");
    const enviar = event => solicitarDatos("/api/progreso", {method:"POST",
      body:JSON.stringify({topicId:"a",event,kind:"hint",attemptId:"estable",draft:"π"})});
    await enviar("open");
    await enviar("help");
    await enviar("attempt");
    return (await enviar("attempt")).json();
  });
  await page.goto("/aislado/");
  const datos = await probar();
  expect(datos.topics.a.attempts).toHaveLength(1);
  expect(datos.topics.a.attempts[0].helpEvents[0].kind).toBe("hint");
  await page.reload();
  expect(await page.evaluate(async () => (await solicitarDatos("/api/progreso")).json())).toEqual(datos);
  await page.evaluate(() => localStorage.setItem("otra", "bien"));
  page.once("dialog", d => d.accept());
  await page.getByText("Borrar demo").click();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage))).toEqual(["otra"]);
  for (const fallo of ["roto","cuota","denegado"]) {
    await page.reload();
    await page.evaluate(() => localStorage.removeItem(claveDemo));
    await page.reload();
    await page.evaluate(fallo => {
      localStorage.removeItem(claveDemo);
      if (fallo === "roto") localStorage.setItem(claveDemo, "{");
      else Storage.prototype[fallo === "cuota" ? "setItem" : "getItem"] = () => {throw Error(fallo)};
    }, fallo);
    expect((await probar()).lastByCollection.c).toBe("a");
    await expect(page.getByRole("status")).toContainText("temporal");
  }
});
