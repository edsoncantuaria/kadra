import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAQMAAAD+wSzIAAAABlBMVEX///+/v7+jQ3Y5AAAADklEQVQI12P4AIX8EAgALgAD/aNpbtEAAAAASUVORK5CYII=",
  "base64",
);
const PROMPT = "Window light sweeps across the portrait";

async function semViolacoes(page: Page) {
  // Mede o estado final, não o meio do fade de entrada.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
}

async function semOverflow(page: Page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
}

const rolagem = (page: Page) =>
  page.evaluate(() => document.body.style.overflow);

async function cadastrar(page: Page) {
  await page.goto("/#/cadastro");
  await page.getByLabel("Name").fill("Ana Lima");
  await page.getByLabel("Email").fill(`ana${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("senha1234");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Create", exact: true }),
  ).toBeVisible();
}

test("landing: sem planos nem modo teste, três idiomas e axe", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /Still frame in/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /plans|credits/i })).toHaveCount(
    0,
  );
  await expect(page.locator("body")).not.toContainText(
    /modo teste|test mode|demo/i,
  );
  await page.getByRole("button", { name: "Orbit" }).click();
  await expect(page.locator('[aria-current="step"]')).toHaveText(
    /Ready · Auto-delete 24h/,
  );
  await semViolacoes(page);
  await page.getByRole("button", { name: "PT", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Entra a foto",
  );
  await page.getByRole("button", { name: "ES", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Entra la foto",
  );
});

test("filmstrip com fotos reais, crédito e câmera parada sem movimento", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const fotos = page.locator(".faixa .quadro img");
  await expect(fotos).toHaveCount(12);
  await expect
    .poll(() =>
      fotos.evaluateAll((imgs) =>
        imgs.every((i) => (i as HTMLImageElement).naturalWidth === 720),
      ),
    )
    .toBe(true);
  const resposta = await page.request.get("/fotos/barco.jpg");
  expect(resposta.headers()["content-type"]).toBe("image/jpeg");
  for (const camera of ["Push-in", "Orbit", "Slow Pan"]) {
    await page.getByRole("button", { name: camera }).click();
    await expect(fotos.first()).toHaveCSS("animation-name", "none");
  }
  await expect(
    page.getByRole("link", { name: "Unsplash", exact: true }),
  ).toHaveAttribute("href", "https://unsplash.com");
  await page.goto("/#/entrar");
  await expect(page.locator(".auth-tira .quadro img")).toHaveCount(4);
  for (const quadro of await page.locator(".auth-tira .quadro").all()) {
    const caixa = await quadro.boundingBox();
    expect(caixa!.width / caixa!.height).toBeCloseTo(9 / 16, 2);
  }
});

test("login sem credenciais preenchidas e erro traduzido", async ({ page }) => {
  await page.goto("/#/entrar");
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page.locator("body")).not.toContainText("@kadra.app");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Wrong email or password.");
  await semViolacoes(page);
});

test("esqueci a senha: pedido com resposta genérica e tela de nova senha", async ({
  page,
}) => {
  await page.goto("/#/entrar");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Recover access" }),
  ).toBeVisible();
  await semViolacoes(page);
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");

  await page.goto("/#/reset?token=invalid");
  await page.getByLabel("New password").fill("senha1234");
  await page.getByLabel("Confirm password").fill("senha1234");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert")).toContainText("invalid or expired");
  await semViolacoes(page);
});

test("estúdio: criar, fila, biblioteca, link verificável, cobrança e exclusão", async ({
  page,
  browser,
}) => {
  await cadastrar(page);
  const nav = page.locator(".trilho nav");
  await expect(nav.getByRole("link")).toHaveText([
    "Create",
    /Queue/,
    "Library",
  ]);
  await semViolacoes(page);

  await page.locator("#input-foto").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByLabel("Scene prompt").fill(PROMPT);
  await page.getByRole("button", { name: "Queue render" }).click();
  await expect(page.getByRole("heading", { name: "Queue" })).toBeVisible();
  await page.getByRole("button", { name: "Completed" }).click();
  await page
    .getByRole("button", { name: "Open in Library" })
    .click({ timeout: 30000 });

  const modal = page.locator("dialog[open]");
  await expect(modal.locator("video")).toBeVisible();
  expect(await rolagem(page)).toBe("hidden");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect.poll(() => rolagem(page)).toBe("");

  await page.getByRole("button", { name: "16:9", exact: true }).click();
  await expect(page.getByText("No scenes here")).toBeVisible();
  await page.getByRole("button", { name: "9:16", exact: true }).click();
  await page.getByLabel("Search by prompt").fill("window");
  await expect(page.getByRole("heading", { name: PROMPT })).toBeVisible();
  await semViolacoes(page);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toContain("kadra-");

  await page.getByRole("button", { name: "Share" }).click();
  await expect(modal).toContainText("Kadra Studio");
  const url = await modal.getByLabel("Public link").inputValue();
  const codigo = await modal.locator(".codigo").innerText();
  await semViolacoes(page);
  await page.keyboard.press("Escape");

  const visitante = await (await browser.newContext()).newPage();
  await visitante.goto(url);
  await expect(visitante.locator(".codigo")).toHaveText(codigo);
  await expect(visitante.getByText("Valid until")).toBeVisible();
  await expect(visitante.locator("video")).toHaveCount(0);
  await semViolacoes(visitante);
  await visitante.getByRole("button", { name: "Confirm and view" }).click();
  await expect(visitante.locator("video")).toBeVisible();
  await visitante.close();

  await expect(nav).not.toContainText(/credits/i);
  await page.locator(".trilho .avatar").click();
  await expect(page.locator("#conta-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#conta-menu")).toBeHidden();
  await page.locator(".trilho .avatar").click();
  await page.mouse.click(700, 20);
  await expect(page.locator("#conta-menu")).toBeHidden();
  await page.locator(".trilho .avatar").click();
  await page.getByRole("link", { name: "Credits & Billing" }).click();
  await expect(
    page.getByRole("heading", { name: "Credits & Billing" }),
  ).toBeVisible();
  // O servidor de teste sobe sem Stripe: compra indisponível.
  await expect(
    page.getByText("online payment is not configured"),
  ).toBeVisible();
  const compras = page.getByRole("button", { name: "Buy credits" });
  await expect(compras).toHaveCount(3);
  for (const botao of await compras.all()) await expect(botao).toBeDisabled();
  await semViolacoes(page);

  await page.goto("/#/biblioteca");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Delete now" }).click();
  await expect(page.getByText("Video deleted.")).toBeVisible();
  await expect(page.getByText("No scenes here")).toBeVisible();
});

for (const largura of [1440, 390]) {
  test(`sem overflow horizontal em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await page.goto("/");
    await semOverflow(page);
    await cadastrar(page);
    for (const rota of ["criar", "fila", "biblioteca", "creditos"]) {
      await page.goto(`/#/${rota}`);
      await expect(page.locator(".cabecalho h1")).toBeVisible();
      await semOverflow(page);
    }
  });
}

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

const CHECKOUT = "https://checkout.stripe.test/sessao";

/** Liga o pagamento só no navegador: nada chega à Stripe. */
async function simularStripe(page: Page, stripeModoTeste: boolean) {
  const pedidos: string[] = [];
  await page.route("**/api/config", async (rota) => {
    const res = await rota.fetch();
    await rota.fulfill({
      json: {
        ...(await res.json()),
        pagamentoDisponivel: true,
        stripeModoTeste,
      },
    });
  });
  await page.route("**/api/creditos", (rota) =>
    rota.fulfill({
      json: {
        creditos: 8,
        pedidos: [
          {
            id: "ord_parcial",
            plano: "criador",
            creditos: 60,
            totalCentavos: 7990,
            pagoCentavos: 3995,
            restanteCentavos: 3995,
            metodo: "pix",
            parcelas: 1,
            status: "parcial",
            recibo: "KD-TESTE1",
            venceEm: null,
          },
        ],
      },
    }),
  );
  await page.route(
    /\/api\/creditos\/(checkout|pedidos\/.+\/quitar)$/,
    (rota) => {
      pedidos.push(new URL(rota.request().url()).pathname);
      return rota.fulfill({ json: { checkoutUrl: CHECKOUT } });
    },
  );
  await page.route(CHECKOUT, (rota) =>
    rota.fulfill({ contentType: "text/html", body: "<h1>checkout</h1>" }),
  );
  return pedidos;
}

const comprar = async (page: Page) => {
  await page.getByRole("button", { name: "Buy credits" }).first().click();
  await page.getByRole("button", { name: "Confirm purchase" }).click();
};
const quitar = (page: Page) =>
  page.getByRole("button", { name: "Pay remaining" }).click();

test.describe("checkout com a Stripe simulada no navegador", () => {
  // O service worker esconderia as requisições do page.route.
  test.use({ serviceWorkers: "block" });

  test("modo teste: pop-up antes do checkout; cancelar não navega", async ({
    page,
  }) => {
    const pedidos = await simularStripe(page, true);
    await cadastrar(page);
    await page.goto("/#/creditos");
    const modal = page.locator("dialog[open]");

    for (const iniciar of [comprar, quitar]) {
      for (const cancelar of [
        () => modal.getByRole("button", { name: "Cancel" }).click(),
        () => page.keyboard.press("Escape"),
        () => page.mouse.click(5, 5),
      ]) {
        await iniciar(page);
        await expect(
          modal.getByRole("heading", { name: "Simulate the payment" }),
        ).toBeVisible();
        await expect(modal.locator("code.cartao")).toHaveText([
          "4242 4242 4242 4242",
          "4000 0000 0000 0002",
        ]);
        await cancelar();
        await expect(modal).toHaveCount(0);
        await expect.poll(() => rolagem(page)).toBe("");
      }
    }
    expect(pedidos).toEqual([]);
    expect(page.url()).toContain("#/creditos");

    await comprar(page);
    expect(await rolagem(page)).toBe("hidden");
    await semViolacoes(page);
    await modal.getByRole("button", { name: "Continue to checkout" }).click();
    await expect(page).toHaveURL(CHECKOUT);
    expect(pedidos).toEqual(["/api/creditos/checkout"]);

    await page.goto("/#/creditos");
    await quitar(page);
    await modal.getByRole("button", { name: "Continue to checkout" }).click();
    await expect(page).toHaveURL(CHECKOUT);
    expect(pedidos[1]).toBe("/api/creditos/pedidos/ord_parcial/quitar");
  });

  test("modo live: vai direto ao checkout, sem pop-up", async ({ page }) => {
    const pedidos = await simularStripe(page, false);
    await cadastrar(page);
    for (const iniciar of [comprar, quitar]) {
      await page.goto("/#/creditos");
      await iniciar(page);
      await expect(page).toHaveURL(CHECKOUT);
    }
    expect(pedidos).toHaveLength(2);
  });

  test("pop-up em pt-BR e es cabe em 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await simularStripe(page, true);
    await cadastrar(page);
    for (const [lang, titulo, continuar] of [
      ["pt", "Simular o pagamento", "Continuar para o checkout"],
      ["es", "Simular el pago", "Continuar al checkout"],
    ]) {
      await page.evaluate((l) => localStorage.setItem("kadra-lang", l), lang);
      await page.goto("/#/creditos");
      await page.reload();
      await page.locator("[data-quitar]").click();
      const modal = page.locator("dialog[open]");
      await expect(modal.getByRole("heading", { name: titulo })).toBeVisible();
      await expect(
        modal.getByRole("button", { name: continuar }),
      ).toBeVisible();
      await semOverflow(page);
      await semViolacoes(page);
    }
  });
});
