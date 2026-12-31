import {test, expect} from "@playwright/test";

test("cola por día de estudio e intervalos", async ({page}) => {
  await page.goto("/web/index.html#progreso");
  await expect(page.locator("#load-status")).toBeHidden();
  const valores = await page.evaluate(() => {
    const marcas = ["01T23:59", "02T00:00", "02T04:59", "02T05:00"];
    const dias = ["UTC","America/Lima","invalida"].map(zona => {
      configurarZona(zona);
      return marcas.map(m => new Date(studyDay(new Date("2026-01-"+m+":00Z"))*86400000).getUTCDate());
    });
    const bien = {status:"solved", helpTracked:true};
    const pista = {...bien, helpEvents:[{phase:"before",kind:"hint"}]};
    const series = [[{status:"reinforce"}],[pista],[bien],[bien,bien],[bien,bien,bien]];
    const historiales = [series[0],series[1],series[4]];
    return {dias, intervalos:series.map(reviewInterval),
      sinValoracion:historiales.map(h => h.every(a => !("rating" in a) && !("cardId" in a)))};
  });
  expect(valores).toEqual({dias:[[1,2,2,2],[1,1,1,2],[1,2,2,2]],intervalos:[1,2,4,10,21],sinValoracion:[true,true,true]});
});
