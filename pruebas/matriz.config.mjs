import local from "../playwright.config.mjs";
import pages from "./pages.config.mjs";

const projects = [], webServer = [pages.webServer];
for (const modo of ["local","pages"]) {
  for (const idioma of ["es","en"]) {
    for (const {name,use} of local.projects) {
      let baseURL = pages.use.baseURL;
      if (modo === "local") {
        const puerto = 18866 + webServer.length;
        baseURL = "http://127.0.0.1:" + puerto + "/";
        webServer.push({...local.webServer, url:baseURL,
          command:"python3 servidor_temporal.py --sin-abrir --port " + puerto});
      }
      projects.push({name:[modo,name,idioma].join("-"), metadata:{modo, idioma},
        use:{...use,baseURL}});
    }
  }
}

export default {
  ...pages, testMatch:"matriz.mjs", projects, webServer,
  workers:2, timeout:180_000, outputDir:"../.playwright-cli/matriz",
};
