import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.stripe.com/v1/checkout/sessions";
const TOLERANCIA_SEGUNDOS = 300;

async function postar(
  fetchFn: typeof fetch,
  chave: string,
  url: string,
  campos: Record<string, string> = {},
) {
  const res = await fetchFn(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chave}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(campos).toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`stripe_http_${res.status}`);
  return (await res.json()) as { id?: string; url?: string };
}

export interface DadosSessao {
  pedidoId: string;
  tipo: "inicial" | "restante";
  centavos: number;
  nome: string;
  urlBase: string;
}

export async function criarSessaoCheckout(
  fetchFn: typeof fetch,
  chave: string,
  dados: DadosSessao,
) {
  const retorno = (resultado: string) =>
    `${dados.urlBase}/?billing=${resultado}#/creditos`;
  const sessao = await postar(fetchFn, chave, API, {
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(dados.centavos),
    "line_items[0][price_data][product_data][name]": dados.nome,
    "metadata[order_id]": dados.pedidoId,
    "metadata[kind]": dados.tipo,
    client_reference_id: dados.pedidoId,
    success_url: retorno("ok"),
    cancel_url: retorno("cancel"),
  });
  if (!sessao.id || !sessao.url) throw new Error("stripe_invalid_session");
  return { id: sessao.id, url: sessao.url };
}

export async function expirarSessao(
  fetchFn: typeof fetch,
  chave: string,
  sessaoId: string,
) {
  await postar(fetchFn, chave, `${API}/${encodeURIComponent(sessaoId)}/expire`);
}

/** Confere o cabeçalho `Stripe-Signature` (esquema v1, HMAC-SHA256). */
export function verificarAssinaturaStripe(
  cabecalho: string | undefined,
  corpo: string,
  segredo: string,
): boolean {
  const partes = (cabecalho ?? "").split(",").map((p) => p.split("="));
  const t = partes.find(([k]) => k === "t")?.[1] ?? "";
  const idade = Math.abs(Date.now() / 1000 - Number(t));
  if (!t || !(idade <= TOLERANCIA_SEGUNDOS)) return false;
  const esperado = createHmac("sha256", segredo)
    .update(`${t}.${corpo}`)
    .digest();
  return partes.some(([k, v]) => {
    if (k !== "v1" || !v) return false;
    const recebido = Buffer.from(v, "hex");
    return (
      recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
    );
  });
}
