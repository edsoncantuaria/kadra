import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash, createHmac, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarApp } from "../src/app.js";
import type { Config } from "../src/config.js";
import type { Email } from "../src/mail.js";
import {
  custoCreditos,
  duracaoMp4,
  tipoFoto,
  validarPagamento,
  valoresPagamento,
  PLANOS,
} from "../src/domain.js";
import {
  FalClient,
  montarInputFal,
  verificarAssinaturaWebhook,
} from "../src/fal.js";
import { MODELOS } from "../src/domain.js";

function cfgTeste(dataDir: string, extra: Partial<Config> = {}): Config {
  return {
    port: 0,
    dataDir,
    falKey: "",
    falModelPadrao: "",
    publicUrl: "https://kadra.example",
    retentionDays: 7,
    dailyLimit: 20,
    simMs: 300,
    pollMs: 200,
    seed: false,
    sessionSecret: "teste",
    stripeSecretKey: "",
    stripeWebhookSecret: "",
    paymentProvider: "",
    smtpHost: "",
    smtpPort: 587,
    smtpUser: "",
    smtpPass: "",
    smtpFrom: "",
    ...extra,
  };
}

// PNG 8x8 válido
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAQMAAAD+wSzIAAAABlBMVEX///+/v7+jQ3Y5AAAADklEQVQI12P4AIX8EAgALgAD/aNpbtEAAAAASUVORK5CYII=",
  "base64",
);

describe("domínio", () => {
  it("custo por modelo e duração", () => {
    expect(custoCreditos("luma-ray2", 5)).toBe(4);
    expect(custoCreditos("luma-ray2", 10)).toBe(7);
    expect(custoCreditos("kling-2.6-pro", 5)).toBe(6);
    expect(custoCreditos("kling-2.6-pro", 10)).toBe(11);
  });

  it("pagamento: parcelado, parcial e validações", () => {
    const plano = PLANOS[1];
    expect(
      validarPagamento(plano, { metodo: "pix", parcelas: 3, parcial: false }),
    ).toBe("installments_card_only");
    expect(
      validarPagamento(plano, {
        metodo: "cartao",
        parcelas: 12,
        parcial: false,
      }),
    ).toBeNull();
    expect(
      validarPagamento(PLANOS[0], {
        metodo: "cartao",
        parcelas: 12,
        parcial: false,
      }),
    ).toBe("min_installment");
    const v = valoresPagamento(plano, {
      metodo: "pix",
      parcelas: 1,
      parcial: true,
    });
    expect(v.agora + v.restante).toBe(plano.precoCentavos);
    expect(v.agora).toBeGreaterThanOrEqual(v.restante);
  });

  it("detecta foto e duração de mp4", () => {
    expect(tipoFoto(new Uint8Array(PNG))).toBe("png");
    expect(tipoFoto(new Uint8Array([1, 2, 3]))).toBeNull();
    const buf = Buffer.alloc(64);
    buf.writeUInt32BE(40, 0);
    buf.write("mvhd", 4, "ascii");
    buf[8] = 0;
    buf.writeUInt32BE(1000, 20);
    buf.writeUInt32BE(12000, 24);
    expect(duracaoMp4(new Uint8Array(buf))).toBe(12);
  });
});

describe("cliente fal.ai", () => {
  it("monta input com câmera e vídeo de referência só quando aceito", () => {
    const kling = MODELOS[0];
    const input = montarInputFal(kling, {
      prompt: "retrato sorri",
      imageUrl: "https://x/foto.jpg",
      videoUrl: "https://x/ref.mp4",
      formato: "9:16",
      duracao: 5,
      movimento: "orbitar",
    });
    expect(input.image_url).toBe("https://x/foto.jpg");
    expect(input.duration).toBe("5");
    expect(String(input.prompt)).toContain("orbital");
    expect(input.video_url).toBeUndefined();
  });

  it("submit/status/result na fila com webhook", async () => {
    const chamadas: Array<{ url: string; init?: RequestInit }> = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      chamadas.push({ url: String(url), init });
      if (String(url).includes("/status")) {
        return Response.json({ status: "COMPLETED" });
      }
      if (init?.method === "POST")
        return Response.json({ request_id: "req-1" });
      return Response.json({ video: { url: "https://cdn/video.mp4" } });
    }) as typeof fetch;
    const fal = new FalClient("chave-teste", fetchFn);
    const { requestId } = await fal.submit(MODELOS[0], {
      prompt: "cena",
      imageUrl: "https://x/foto.jpg",
      formato: "9:16",
      duracao: 5,
      movimento: "aproximar",
      webhookUrl: "https://kadra.example/api/webhooks/fal",
    });
    expect(requestId).toBe("req-1");
    expect(chamadas[0].url).toContain("queue.fal.run/fal-ai/kling-video");
    expect(chamadas[0].url).toContain("fal_webhook=");
    expect(
      (chamadas[0].init?.headers as Record<string, string>).Authorization,
    ).toBe("Key chave-teste");
    expect((await fal.status(MODELOS[0], requestId)).status).toBe("COMPLETED");
    expect((await fal.result(MODELOS[0], requestId)).videoUrl).toContain(
      "video.mp4",
    );
  });

  it("verifica assinatura Ed25519 do webhook e rejeita adulteração", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const jwk = publicKey.export({ format: "jwk" }) as { x: string };
    const corpo = new TextEncoder().encode(
      JSON.stringify({ request_id: "req-1", status: "OK" }),
    );
    const ts = String(Math.floor(Date.now() / 1000));
    const hash = createHash("sha256").update(corpo).digest("hex");
    const mensagem = Buffer.from(
      ["req-1", "user-1", ts, hash].join("\n"),
      "utf8",
    );
    const assinatura = sign(null, mensagem, privateKey).toString("hex");
    const headers = {
      requestId: "req-1",
      userId: "user-1",
      timestamp: ts,
      signature: assinatura,
    };
    expect(verificarAssinaturaWebhook(headers, corpo, [{ x: jwk.x }])).toBe(
      true,
    );
    const adulterado = new TextEncoder().encode(
      '{"request_id":"req-1","status":"OK","x":1}',
    );
    expect(
      verificarAssinaturaWebhook(headers, adulterado, [{ x: jwk.x }]),
    ).toBe(false);
    expect(
      verificarAssinaturaWebhook({ ...headers, timestamp: "1" }, corpo, [
        { x: jwk.x },
      ]),
    ).toBe(false);
  });
});

describe("API completa em modo teste", () => {
  let dir: string;
  let ctx: ReturnType<typeof criarApp>;
  let cookie = "";

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "kadra-test-"));
    ctx = criarApp({ cfg: cfgTeste(dir) });
    const res = await ctx.app.request("/api/auth/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Teste",
        email: "t@kadra.app",
        senha: "senha1234",
      }),
    });
    expect(res.status).toBe(201);
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
  });

  afterEach(() => {
    ctx.parar();
    rmSync(dir, { recursive: true, force: true });
  });

  async function criarJob(prompt = "retrato ganha movimento") {
    const form = new FormData();
    form.set("prompt", prompt);
    form.set("modelo", "luma-ray2");
    form.set("formato", "9:16");
    form.set("duracao", "5");
    form.set("movimento", "aproximar");
    form.set("foto", new File([PNG], "foto.png", { type: "image/png" }));
    return ctx.app.request("/api/jobs", {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
  }

  it("ciclo: criar → fila → pronto → baixar → compartilhar", async () => {
    const res = await criarJob();
    expect(res.status).toBe(201);
    const { job } = (await res.json()) as {
      job: { id: string; custo: number };
    };
    expect(job.custo).toBe(4);

    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 400));
      await ctx.tick();
      const check = await ctx.app.request("/api/jobs", {
        headers: { Cookie: cookie },
      });
      const estado = (await check.json()) as {
        jobs: Array<{ status: string }>;
      };
      if (estado.jobs[0]?.status === "pronto") break;
    }

    const lista = await ctx.app.request("/api/jobs", {
      headers: { Cookie: cookie },
    });
    const dados = (await lista.json()) as {
      jobs: Array<{ status: string; temResultado: boolean }>;
      creditos: number;
    };
    expect(dados.jobs[0].status).toBe("pronto");
    expect(dados.jobs[0].temResultado).toBe(true);
    expect(dados.creditos).toBe(4); // 8 boas-vindas - 4

    const download = await ctx.app.request(
      `/api/jobs/${job.id}/arquivo/resultado?baixar=1`,
      { headers: { Cookie: cookie } },
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect((await download.arrayBuffer()).byteLength).toBeGreaterThan(1000);

    await verificarLinkCompartilhado(job.id);
  });

  async function verificarLinkCompartilhado(jobId: string) {
    const semSessao = await ctx.app.request(`/api/jobs/${jobId}/share`, {
      method: "POST",
    });
    expect(semSessao.status).toBe(401);

    const criado = await ctx.app.request(`/api/jobs/${jobId}/share`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(criado.status).toBe(201);
    const link = (await criado.json()) as {
      token: string;
      codigo: string;
      emissor: string;
      expiraEm: string;
    };
    expect(link.emissor).toBe("Kadra Studio");
    expect(link.codigo).toMatch(/^[0-9A-F]{6}$/);
    const validade = Date.parse(link.expiraEm) - Date.now();
    expect(validade).toBeGreaterThan(23 * 3600000);
    expect(validade).toBeLessThanOrEqual(24 * 3600000);
    const linha = ctx.db.prepare("SELECT token_hash FROM shares").get() as {
      token_hash: string;
    };
    expect(linha.token_hash).not.toBe(link.token);

    const base = `/api/publico/share/${link.token}`;
    const meta = await ctx.app.request(base);
    expect(await meta.json()).toEqual({
      codigo: link.codigo,
      emissor: link.emissor,
      expiraEm: link.expiraEm,
    });
    const confirmado = await ctx.app.request(`${base}/confirmar`, {
      method: "POST",
    });
    expect(confirmado.status).toBe(200);
    const video = await ctx.app.request(`${base}/video`);
    expect(video.status).toBe(200);
    expect(video.headers.get("cache-control")).toBe("no-store");

    const origem = ctx.db
      .prepare("SELECT share_token FROM jobs WHERE id = ?")
      .get(jobId) as { share_token: string };
    const vazamento = await ctx.app.request(
      `/api/publico/arquivo/${origem.share_token}/resultado`,
    );
    expect(vazamento.status).toBe(404);

    ctx.db
      .prepare("UPDATE shares SET expira_em = ?")
      .run(new Date(Date.now() - 1000).toISOString());
    for (const caminho of [base, `${base}/video`]) {
      expect((await ctx.app.request(caminho)).status).toBe(404);
    }
  }

  it("valida foto, prompt e saldo", async () => {
    const form = new FormData();
    form.set("prompt", "cena");
    form.set(
      "foto",
      new File(["não é imagem"], "x.txt", { type: "text/plain" }),
    );
    const res = await ctx.app.request("/api/jobs", {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
    expect(res.status).toBe(400);

    await criarJob();
    await criarJob();
    const semSaldo = await criarJob();
    expect(semSaldo.status).toBe(402);
  });

  it("cancelar estorna créditos", async () => {
    const res = await criarJob();
    const { job } = (await res.json()) as { job: { id: string } };
    const cancel = await ctx.app.request(`/api/jobs/${job.id}/cancelar`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(cancel.status).toBe(200);
    const eu = await ctx.app.request("/api/auth/eu", {
      headers: { Cookie: cookie },
    });
    const { usuario } = (await eu.json()) as { usuario: { creditos: number } };
    expect(usuario.creditos).toBe(8);
  });

  it("sem Stripe: checkout e quitar respondem 503 e nada muda", async () => {
    const config = await ctx.app.request("/api/config");
    expect(await config.json()).toMatchObject({ pagamentoDisponivel: false });
    for (const caminho of ["checkout", "pedidos/ord_x/quitar"]) {
      const res = await ctx.app.request(`/api/creditos/${caminho}`, {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ plano: "criador", metodo: "pix" }),
      });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ erro: "payment_unavailable" });
    }
    const conta = await ctx.app.request("/api/creditos", {
      headers: { Cookie: cookie },
    });
    expect(await conta.json()).toMatchObject({ creditos: 8, pedidos: [] });
  });

  it("auto-exclusão apaga arquivos vencidos", async () => {
    const res = await criarJob();
    const { job } = (await res.json()) as { job: { id: string } };
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 400));
      await ctx.tick();
      const check = await ctx.app.request("/api/jobs", {
        headers: { Cookie: cookie },
      });
      const estado = (await check.json()) as {
        jobs: Array<{ status: string }>;
      };
      if (estado.jobs[0]?.status === "pronto") break;
    }
    ctx.db
      .prepare("UPDATE jobs SET expira_em = ? WHERE id = ?")
      .run(new Date(Date.now() - 1000).toISOString(), job.id);
    expect(ctx.expurgarExpirados()).toBe(1);
    const download = await ctx.app.request(
      `/api/jobs/${job.id}/arquivo/resultado`,
      {
        headers: { Cookie: cookie },
      },
    );
    expect(download.status).toBe(404);
  });

  it("webhook sem assinatura válida é rejeitado", async () => {
    const res = await ctx.app.request("/api/webhooks/fal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: "x", status: "OK" }),
    });
    expect(res.status).toBe(401);
  });
});

const SEGREDO = "whsec_teste";

function cadastrarEm(ctx: ReturnType<typeof criarApp>, email: string) {
  return ctx.app
    .request("/api/auth/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Teste", email, senha: "senha1234" }),
    })
    .then((res) => res.headers.get("set-cookie")?.split(";")[0] ?? "");
}

function postarEm(
  ctx: ReturnType<typeof criarApp>,
  caminho: string,
  corpo: unknown,
  cookie = "",
) {
  return ctx.app.request(caminho, {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

describe("cobrança com Stripe", () => {
  let dir: string;
  let ctx: ReturnType<typeof criarApp>;
  let cookie: string;
  let enviados: URLSearchParams[];
  let stripeFora: boolean;
  let eventos = 0;

  const fetchStripe = (async (url: string, init?: RequestInit) => {
    expect(String(url)).toContain(
      "https://api.stripe.com/v1/checkout/sessions",
    );
    if (stripeFora) return new Response("", { status: 500 });
    if (String(url).endsWith("/expire")) return Response.json({});
    enviados.push(new URLSearchParams(String(init?.body)));
    const id = `cs_${enviados.length}`;
    return Response.json({ id, url: `https://checkout.stripe.test/${id}` });
  }) as typeof fetch;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "kadra-pay-"));
    enviados = [];
    stripeFora = false;
    ctx = criarApp({
      cfg: cfgTeste(dir, {
        stripeSecretKey: "sk_teste",
        stripeWebhookSecret: SEGREDO,
      }),
      fetchFn: fetchStripe,
    });
    cookie = await cadastrarEm(ctx, "pay@kadra.app");
  });

  afterEach(() => {
    ctx.parar();
    rmSync(dir, { recursive: true, force: true });
  });

  async function comprar(parcial = false) {
    const res = await postarEm(
      ctx,
      "/api/creditos/checkout",
      { plano: "criador", metodo: "pix", parcelas: 1, parcial },
      cookie,
    );
    expect(res.status).toBe(201);
    return (await res.json()) as {
      pedido: { id: string; status: string; pagoCentavos: number };
      checkoutUrl: string;
    };
  }

  function webhook(
    pedidoId: string,
    opcoes: {
      type?: string;
      kind?: string;
      amount?: number;
      status?: string;
      id?: string;
      segredo?: string;
      t?: number;
    } = {},
  ) {
    const corpo = JSON.stringify({
      id: opcoes.id ?? `evt_${++eventos}`,
      type: opcoes.type ?? "checkout.session.completed",
      data: {
        object: {
          payment_status: opcoes.status ?? "paid",
          amount_total: opcoes.amount ?? 7990,
          currency: "brl",
          metadata: { order_id: pedidoId, kind: opcoes.kind ?? "inicial" },
        },
      },
    });
    const t = opcoes.t ?? Math.floor(Date.now() / 1000);
    const v1 = createHmac("sha256", opcoes.segredo ?? SEGREDO)
      .update(`${t}.${corpo}`)
      .digest("hex");
    return ctx.app.request("/api/webhooks/stripe", {
      method: "POST",
      headers: { "Stripe-Signature": `t=${t},v1=${v1}` },
      body: corpo,
    });
  }

  async function conta() {
    const res = await ctx.app.request("/api/creditos", {
      headers: { Cookie: cookie },
    });
    return (await res.json()) as {
      creditos: number;
      pedidos: Array<{ status: string; pagoCentavos: number }>;
    };
  }

  it("checkout cria pedido pendente com o valor do servidor", async () => {
    const { pedido, checkoutUrl } = await comprar();
    expect(pedido).toMatchObject({ status: "pendente", pagoCentavos: 0 });
    expect(checkoutUrl).toContain("checkout.stripe.test");
    const form = enviados[0];
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("7990");
    expect(form.get("metadata[order_id]")).toBe(pedido.id);
    expect(form.get("metadata[kind]")).toBe("inicial");
    expect(form.get("success_url")).toBe(
      "https://kadra.example/?billing=ok#/creditos",
    );
    expect((await conta()).creditos).toBe(8);
  });

  it("parcela mínima continua rejeitada", async () => {
    const res = await postarEm(
      ctx,
      "/api/creditos/checkout",
      { plano: "avulso", metodo: "cartao", parcelas: 12 },
      cookie,
    );
    expect(res.status).toBe(400);
    expect(enviados).toHaveLength(0);
  });

  it("falha da Stripe marca o pedido e responde 502", async () => {
    stripeFora = true;
    const res = await postarEm(
      ctx,
      "/api/creditos/checkout",
      { plano: "criador", metodo: "pix" },
      cookie,
    );
    expect(res.status).toBe(502);
    expect((await conta()).pedidos[0].status).toBe("falhou");
  });

  it("assinatura inválida ou antiga: 401", async () => {
    const { pedido } = await comprar();
    const forjada = await webhook(pedido.id, { segredo: "outro" });
    expect(forjada.status).toBe(401);
    const antiga = await webhook(pedido.id, {
      t: Math.floor(Date.now() / 1000) - 301,
    });
    expect(antiga.status).toBe(401);
    expect((await conta()).creditos).toBe(8);
  });

  it("unpaid não credita; confirmação assíncrona credita uma vez", async () => {
    const { pedido } = await comprar();
    await webhook(pedido.id, { status: "unpaid" });
    expect((await conta()).creditos).toBe(8);
    const sucesso = "checkout.session.async_payment_succeeded";
    await webhook(pedido.id, { type: sucesso });
    await webhook(pedido.id, { type: sucesso });
    expect((await conta()).creditos).toBe(68);
  });

  it("completed pago credita; repetição não credita de novo", async () => {
    const { pedido } = await comprar();
    expect((await webhook(pedido.id, { id: "evt_fixo" })).status).toBe(200);
    await webhook(pedido.id, { id: "evt_fixo" });
    await webhook(pedido.id);
    await webhook(pedido.id, { type: "checkout.session.expired" });
    const dados = await conta();
    expect(dados.creditos).toBe(68);
    expect(dados.pedidos[0]).toMatchObject({
      status: "pago",
      pagoCentavos: 7990,
    });
  });

  it("parcial: só credita depois do restante", async () => {
    const { pedido } = await comprar(true);
    await webhook(pedido.id, { amount: 3995 });
    let dados = await conta();
    expect(dados.creditos).toBe(8);
    expect(dados.pedidos[0].status).toBe("parcial");

    const res = await postarEm(
      ctx,
      `/api/creditos/pedidos/${pedido.id}/quitar`,
      {},
      cookie,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      checkoutUrl: "https://checkout.stripe.test/cs_2",
    });
    expect(enviados[1].get("metadata[kind]")).toBe("restante");
    expect(enviados[1].get("line_items[0][price_data][unit_amount]")).toBe(
      "3995",
    );
    expect((await conta()).pedidos[0].status).toBe("parcial");

    await webhook(pedido.id, { kind: "restante", amount: 3995 });
    await webhook(pedido.id, { kind: "restante", amount: 3995 });
    dados = await conta();
    expect(dados.creditos).toBe(68);
    expect(dados.pedidos[0]).toMatchObject({
      status: "pago",
      pagoCentavos: 7990,
    });
  });

  it("valor divergente não credita", async () => {
    const { pedido } = await comprar();
    await webhook(pedido.id, { amount: 100 });
    const dados = await conta();
    expect(dados.creditos).toBe(8);
    expect(dados.pedidos[0].status).toBe("pendente");
  });

  it("pagamento falho ou expirado encerra o pedido pendente", async () => {
    const falho = (await comprar()).pedido.id;
    const vencido = (await comprar()).pedido.id;
    await webhook(falho, {
      type: "checkout.session.async_payment_failed",
    });
    await webhook(vencido, { type: "checkout.session.expired" });
    const dados = await conta();
    expect(dados.pedidos.map((p) => p.status).sort()).toEqual([
      "expirado",
      "falhou",
    ]);
    expect(dados.creditos).toBe(8);
  });

  it("quitar pedido alheio: 404; sem sessão: 401", async () => {
    const { pedido } = await comprar(true);
    await webhook(pedido.id, { amount: 3995 });
    const caminho = `/api/creditos/pedidos/${pedido.id}/quitar`;
    const outro = await cadastrarEm(ctx, "outro@kadra.app");
    expect((await postarEm(ctx, caminho, {}, outro)).status).toBe(404);
    expect((await postarEm(ctx, caminho, {})).status).toBe(401);
    expect(enviados).toHaveLength(1);
  });
});

describe("config pública da Stripe", () => {
  it.each([
    ["sk_test_exemplo123", true],
    ["sk_live_exemplo123", false],
    ["", false],
  ])("chave %j → stripeModoTeste %s", async (chave, esperado) => {
    const dir = mkdtempSync(join(tmpdir(), "kadra-cfg-"));
    const ctx = criarApp({
      cfg: cfgTeste(dir, {
        stripeSecretKey: chave,
        stripeWebhookSecret: "whsec_exemplo",
      }),
    });
    try {
      const corpo = await (await ctx.app.request("/api/config")).text();
      expect(JSON.parse(corpo).stripeModoTeste).toBe(esperado);
      expect(corpo).not.toMatch(/sk_|exemplo/);
    } finally {
      ctx.parar();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("recuperação de senha", () => {
  let dir: string;
  let ctx: ReturnType<typeof criarApp>;
  let cookie: string;
  let emails: Email[];

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "kadra-reset-"));
    emails = [];
    ctx = criarApp({
      cfg: cfgTeste(dir),
      enviarEmail: async (email) => void emails.push(email),
    });
    cookie = await cadastrarEm(ctx, "senha@kadra.app");
  });

  afterEach(() => {
    ctx.parar();
    rmSync(dir, { recursive: true, force: true });
  });

  const esqueci = (email: string) =>
    postarEm(ctx, "/api/auth/esqueci", { email, idioma: "pt" });
  const redefinir = (token: string, senha = "novasenha1") =>
    postarEm(ctx, "/api/auth/redefinir", { token, senha });
  const tokenDe = (email: Email) =>
    email.text.match(
      /https:\/\/kadra\.example\/#\/reset\?token=([\w-]+)/,
    )?.[1] ?? "";

  it("responde igual com ou sem conta e guarda só o hash", async () => {
    const existe = await esqueci("senha@kadra.app");
    const naoExiste = await esqueci("ninguem@kadra.app");
    expect([existe.status, naoExiste.status]).toEqual([200, 200]);
    expect(await existe.text()).toBe(await naoExiste.text());
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toBe("Redefina sua senha da Kadra");
    const linhas = ctx.db
      .prepare("SELECT token_hash FROM password_resets")
      .all();
    const hash = createHash("sha256").update(tokenDe(emails[0])).digest("hex");
    expect(linhas).toEqual([{ token_hash: hash }]);
  });

  it("troca a senha, derruba sessões e recusa reuso", async () => {
    await esqueci("senha@kadra.app");
    await esqueci("senha@kadra.app");
    const [antigo, novo] = emails.map(tokenDe);
    expect((await redefinir(antigo)).status).toBe(400);
    expect((await redefinir(novo, "curta")).status).toBe(400);
    expect((await redefinir(novo)).status).toBe(200);
    const eu = await ctx.app.request("/api/auth/eu", {
      headers: { Cookie: cookie },
    });
    expect(eu.status).toBe(401);
    const entrar = (senha: string) =>
      postarEm(ctx, "/api/auth/entrar", { email: "senha@kadra.app", senha });
    expect((await entrar("senha1234")).status).toBe(401);
    expect((await entrar("novasenha1")).status).toBe(200);
    const reuso = await redefinir(novo);
    expect(await reuso.json()).toEqual({ erro: "reset_invalid" });
  });

  it("recusa token expirado", async () => {
    await esqueci("senha@kadra.app");
    ctx.db
      .prepare("UPDATE password_resets SET expires_at = ?")
      .run(new Date(Date.now() - 1000).toISOString());
    expect((await redefinir(tokenDe(emails[0]))).status).toBe(400);
  });

  it("limita pedidos e tentativas por IP", async () => {
    for (let i = 0; i < 5; i++)
      expect((await esqueci("x@kadra.app")).status).toBe(200);
    expect((await esqueci("x@kadra.app")).status).toBe(429);
    for (let i = 0; i < 10; i++)
      expect((await redefinir("nada")).status).toBe(400);
    expect((await redefinir("nada")).status).toBe(429);
  });
});
