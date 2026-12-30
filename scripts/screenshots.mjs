import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";

const port = Number(process.env.KADRA_SHOTS_PORT ?? 4391);
rmSync(".shots-data", { recursive: true, force: true });
mkdirSync("capturas", { recursive: true });
const server = spawn("node", ["dist/main.js"], {
  env: {
    ...process.env,
    PORT: String(port),
    KADRA_DATA_DIR: ".shots-data",
    KADRA_SIM_MS: "2500",
    KADRA_SEED: "1",
  },
  stdio: "inherit",
});
const base = `http://127.0.0.1:${port}`;
let saudavel = false;
for (let i = 0; i < 120; i++) {
  try {
    if ((await fetch(`${base}/api/health`)).ok) {
      saudavel = true;
      break;
    }
  } catch {
    /* aguarda */
  }
  await new Promise((r) => setTimeout(r, 500));
}
if (!saudavel) throw new Error("servidor de capturas não subiu");
const browser = await chromium.launch();
try {
  for (const [nome, width, height] of [
    ["1440", 1440, 1000],
    ["390", 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(20000);
    await page.goto(base);
    await page.waitForTimeout(3800);
    await page.screenshot({ path: `capturas/landing-${nome}.png` });
    await page.goto(`${base}/#/entrar`);
    await page.getByLabel("Email").fill("studio@kadra.app");
    await page.getByLabel("Password").fill("kadra1234");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForTimeout(4800);
    await page.screenshot({ path: `capturas/criar-${nome}.png` });
    await page.evaluate(() => {
      window.location.hash = "#/biblioteca";
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `capturas/biblioteca-${nome}.png` });
    await page.evaluate(() => {
      window.location.hash = "#/creditos";
    });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `capturas/creditos-${nome}.png` });
    await page.close();
  }
  console.log("capturas em capturas/");
} finally {
  await browser.close();
  server.kill();
  rmSync(".shots-data", { recursive: true, force: true });
}
