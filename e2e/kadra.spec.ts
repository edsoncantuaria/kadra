import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAQMAAAD+wSzIAAAABlBMVEX///+/v7+jQ3Y5AAAADklEQVQI12P4AIX8EAgALgAD/aNpbtEAAAAASUVORK5CYII=",
  "base64",
);

test("landing apresenta o produto e passa no axe", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Foto parada/ }),
  ).toBeVisible();
  await expect(page.getByText("Modo teste: simulador local")).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
});

test("ciclo completo: entrar, criar, fila, biblioteca, baixar", async ({
  page,
}) => {
  await page.goto("/#/entrar");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Criar vídeo" }),
  ).toBeVisible();

  await page.locator("#input-foto").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page
    .locator("#prompt")
    .fill("Retrato ganha respiro, luz da janela varre o rosto");
  await page.getByRole("button", { name: "Enviar para a fila" }).click();

  await expect(page.getByRole("heading", { name: "Fila" })).toBeVisible();
  await expect(page.getByText("Pronto").first()).toBeVisible({
    timeout: 30000,
  });

  await page.evaluate(() => {
    location.hash = "#/biblioteca";
  });
  await expect(page.getByRole("heading", { name: "Biblioteca" })).toBeVisible();
  await page.locator(".biblio-item").first().click();
  await expect(page.locator(".modal video")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Baixar vídeo" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain("kadra-");
});

test("créditos: checkout parcial e recibo", async ({ page }) => {
  await page.goto("/#/entrar");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Criar vídeo" }),
  ).toBeVisible();
  await page.evaluate(() => {
    location.hash = "#/creditos";
  });
  await expect(page.getByRole("heading", { name: "Créditos" })).toBeVisible();
  await page.getByRole("button", { name: "Comprar créditos" }).nth(1).click();
  await expect(page.getByText("CHECKOUT DEMO")).toBeVisible();
  await page.getByRole("switch", { name: "Pagar metade agora" }).click();
  await expect(
    page.getByText("Restante em 7 dias", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar (demo)" }).click();
  await expect(page.getByText(/RECIBO KD-/)).toBeVisible();
});

test("PWA instalável: manifest e service worker", async ({ page }) => {
  await page.goto("/");
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector(
      'link[rel="manifest"]',
    ) as HTMLLinkElement;
    const res = await fetch(link.href);
    return res.json();
  });
  expect(manifest.name).toContain("Kadra");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active ?? reg.installing ?? reg.waiting);
  });
  expect(sw).toBe(true);
});
