import config from "../playwright.config.mjs";

const baseURL = "http://127.0.0.1:18866/biblioteca-repasos/";
export default {
  ...config, testDir: ".", testMatch: "pages.mjs", reporter: "list",
  outputDir: "../.playwright-cli/pages",
  use: {...config.use, baseURL},
  webServer: {...config.webServer, command: "python3 sitio.py", url: baseURL}
};
