import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./pruebas",
  testMatch: "**/*.spec.{mjs,cjs,js}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  timeout: 30_000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:18865",
    reducedMotion: "reduce",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "python3 pruebas/servidor_temporal.py --sin-abrir --port 18865",
    url: "http://127.0.0.1:18865/",
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "ignore",
    timeout: 20_000,
  },
  projects: [
    {
      name: "desktop",
      use: {
        browserName: "chromium",
        viewport: { width: 1440, height: 900 },
        launchOptions: process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : {},
      },
    },
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
        launchOptions: process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : {},
      },
    },
  ],
});
