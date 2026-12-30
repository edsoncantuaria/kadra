import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarApp } from "../src/app.js";
import type { Config } from "../src/config.js";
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

  it("checkout parcial, quitar restante e recibo", async () => {
    const res = await ctx.app.request("/api/creditos/checkout", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        plano: "criador",
        metodo: "pix",
        parcelas: 1,
        parcial: true,
      }),
    });
    expect(res.status).toBe(201);
    const { pedido, creditos } = (await res.json()) as {
      pedido: {
        id: string;
        status: string;
        recibo: string;
        restanteCentavos: number;
      };
      creditos: number;
    };
    expect(pedido.status).toBe("parcial");
    expect(pedido.recibo).toMatch(/^KD-/);
    expect(pedido.restanteCentavos).toBeGreaterThan(0);
    expect(creditos).toBe(68);

    const quitar = await ctx.app.request(
      `/api/creditos/pedidos/${pedido.id}/quitar`,
      {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: "{}",
      },
    );
    const { pedido: pago } = (await quitar.json()) as {
      pedido: { status: string; restanteCentavos: number };
    };
    expect(pago.status).toBe("pago");
    expect(pago.restanteCentavos).toBe(0);
  });

  it("checkout cartão parcelado e rejeição de parcela mínima", async () => {
    const ok = await ctx.app.request("/api/creditos/checkout", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        plano: "estudio",
        metodo: "cartao",
        parcelas: 12,
        parcial: false,
      }),
    });
    expect(ok.status).toBe(201);
    const ruim = await ctx.app.request("/api/creditos/checkout", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        plano: "avulso",
        metodo: "cartao",
        parcelas: 12,
        parcial: false,
      }),
    });
    expect(ruim.status).toBe(400);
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
