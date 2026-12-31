import config from "../playwright.config.mjs";
export default {
  ...config, webServer: {...config.webServer, cwd: process.cwd()}, testDir: ".", testMatch: "impresion.mjs", retries: 0,
  reporter: "list", projects: [{ name:"print", use: {
    ...config.projects[0].use, channel:"chromium",
  } }],
};
