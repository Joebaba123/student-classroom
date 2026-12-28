import { defineConfig, devices } from "@playwright/test";

const port = 3107;
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    // CI installs Playwright's browser. Locally, use the Chrome already installed.
    channel: process.env.CI ? undefined : "chrome",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.CI ? undefined : "chrome" } },
  ],
  webServer: {
    command: `node -e "fs.rmSync('.data/e2e',{recursive:true,force:true});fs.mkdirSync('.data',{recursive:true})" && npx next start -p ${port}`,
    url: `http://localhost:${port}/api/health`,
    env: { LOCAL_DB_DIR: ".data/e2e", DATABASE_URL: "" },
    timeout: 60_000,
  },
});
