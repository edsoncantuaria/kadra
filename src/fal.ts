import {
  createHash,
  createPublicKey,
  verify as cryptoVerify,
} from "node:crypto";
import type { Modelo } from "./domain.js";

export interface FalSubmitInput {
  prompt: string;
  imageUrl: string;
  videoUrl?: string;
  formato: string;
  duracao: number;
  movimento: string;
  webhookUrl?: string;
}

export interface FalStatus {
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | string;
  queuePosition?: number;
  logs?: Array<{ message: string }>;
}

const MOVIMENTO_PROMPT: Record<string, string> = {
  aproximar: "slow camera push-in",
  afastar: "slow camera pull-back",
  panoramica: "smooth horizontal camera pan",
  orbitar: "slow orbital camera move around the subject",
  fixo: "locked-off camera, subject motion only",
};

export function montarInputFal(modelo: Modelo, input: FalSubmitInput) {
  const prompt = `${input.prompt}. Camera: ${MOVIMENTO_PROMPT[input.movimento] ?? input.movimento}.`;
  const base: Record<string, unknown> = {
    prompt,
    image_url: input.imageUrl,
    duration: String(input.duracao),
    aspect_ratio: input.formato,
  };
  if (modelo.id === "luma-ray2") {
    base.loop = true;
    delete base.duration;
  }
  if (input.videoUrl && modelo.aceitaVideoReferencia) {
    base.video_url = input.videoUrl;
  }
  return base;
}

export class FalClient {
  constructor(
    private key: string,
    private fetchFn: typeof fetch = fetch,
    private baseUrl = "https://queue.fal.run",
  ) {}

  private headers() {
    return {
      Authorization: `Key ${this.key}`,
      "Content-Type": "application/json",
    };
  }

  async submit(
    modelo: Modelo,
    input: FalSubmitInput,
  ): Promise<{ requestId: string }> {
    const url = new URL(`${this.baseUrl}/${modelo.endpoint}`);
    if (input.webhookUrl) url.searchParams.set("fal_webhook", input.webhookUrl);
    const res = await this.fetchFn(url.toString(), {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(montarInputFal(modelo, input)),
    });
    if (!res.ok)
      throw new Error(`fal.ai recusou o envio (HTTP ${res.status}).`);
    const json = (await res.json()) as { request_id?: string };
    if (!json.request_id) throw new Error("fal.ai não devolveu request_id.");
    return { requestId: json.request_id };
  }

  async status(modelo: Modelo, requestId: string): Promise<FalStatus> {
    const res = await this.fetchFn(
      `${this.baseUrl}/${modelo.endpoint}/requests/${requestId}/status?logs=1`,
      { headers: this.headers() },
    );
    if (!res.ok) throw new Error(`fal.ai status HTTP ${res.status}.`);
    const json = (await res.json()) as {
      status: string;
      queue_position?: number;
      logs?: Array<{ message: string }>;
    };
    return {
      status: json.status,
      queuePosition: json.queue_position,
      logs: json.logs,
    };
  }

  async result(
    modelo: Modelo,
    requestId: string,
  ): Promise<{ videoUrl: string }> {
    const res = await this.fetchFn(
      `${this.baseUrl}/${modelo.endpoint}/requests/${requestId}`,
      { headers: this.headers() },
    );
    if (!res.ok) throw new Error(`fal.ai resultado HTTP ${res.status}.`);
    const json = (await res.json()) as {
      video?: { url?: string };
      payload?: { video?: { url?: string } };
    };
    const videoUrl = json.video?.url ?? json.payload?.video?.url;
    if (!videoUrl) throw new Error("Resultado sem vídeo.");
    return { videoUrl };
  }

  async cancel(modelo: Modelo, requestId: string): Promise<void> {
    await this.fetchFn(
      `${this.baseUrl}/${modelo.endpoint}/requests/${requestId}/cancel`,
      { method: "PUT", headers: this.headers() },
    ).catch(() => undefined);
  }
}

export interface WebhookHeaders {
  requestId?: string;
  userId?: string;
  timestamp?: string;
  signature?: string;
}

let jwksCache: { keys: Array<{ x?: string }>; fetchedAt: number } | null = null;

export async function buscarJwks(
  fetchFn: typeof fetch = fetch,
): Promise<Array<{ x?: string }>> {
  const agoraMs = Date.now();
  if (jwksCache && agoraMs - jwksCache.fetchedAt < 24 * 60 * 60 * 1000) {
    return jwksCache.keys;
  }
  const res = await fetchFn("https://rest.fal.ai/.well-known/jwks.json");
  if (!res.ok) throw new Error("JWKS indisponível.");
  const json = (await res.json()) as { keys?: Array<{ x?: string }> };
  jwksCache = { keys: json.keys ?? [], fetchedAt: agoraMs };
  return jwksCache.keys;
}

/**
 * Verificação oficial do webhook fal.ai: Ed25519 sobre
 * request_id \n user_id \n timestamp \n sha256_hex(corpo), chaves via JWKS,
 * tolerância de ±300s no timestamp.
 */
export function verificarAssinaturaWebhook(
  headers: WebhookHeaders,
  corpo: Uint8Array,
  chaves: Array<{ x?: string }>,
  agoraSegundos = Math.floor(Date.now() / 1000),
): boolean {
  const { requestId, userId, timestamp, signature } = headers;
  if (!requestId || !userId || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(agoraSegundos - ts) > 300) return false;
  const hash = createHash("sha256").update(corpo).digest("hex");
  const mensagem = Buffer.from(
    [requestId, userId, timestamp, hash].join("\n"),
    "utf8",
  );
  let assinatura: Buffer;
  try {
    assinatura = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  for (const chave of chaves) {
    if (!chave.x) continue;
    try {
      const raw = Buffer.from(chave.x, "base64url");
      const keyObject = createPublicKey({
        key: { kty: "OKP", crv: "Ed25519", x: raw.toString("base64url") },
        format: "jwk",
      });
      if (cryptoVerify(null, mensagem, keyObject, assinatura)) return true;
    } catch {
      continue;
    }
  }
  return false;
}
