import { defineConfig } from "@playwright/test";

const port = 4319;

export default defineConfig({
  testDir: "e2e",
  timeout: 90000,
  retries: 0,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  webServer: {
    command: `node dist/main.js`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      PORT: String(port),
      KADRA_DATA_DIR: ".e2e-data",
      KADRA_SIM_MS: "2500",
      KADRA_SEED: "1",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
      SMTP_HOST: "",
    },
  },
});
