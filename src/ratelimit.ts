import type { Context } from "hono";

const LOOPBACK = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];

interface Ambiente {
  incoming?: { socket?: { remoteAddress?: string } };
}

/**
 * IP do cliente. `X-Forwarded-For` só vale quando a conexão vem de um proxy na
 * própria máquina; de fora, o cabeçalho é forjável.
 */
function ipDe(c: Context): string {
  const par =
    (c.env as Ambiente | undefined)?.incoming?.socket?.remoteAddress ?? "";
  if (!LOOPBACK.includes(par)) return par;
  return c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim() || par;
}

/** Janela fixa em memória, por IP. Devolve true quando o pedido cabe. */
export function limitePorIp(maximo: number, janelaMs: number) {
  const janelas = new Map<string, { inicio: number; n: number }>();
  return (c: Context): boolean => {
    const agora = Date.now();
    for (const [ip, j] of janelas)
      if (agora - j.inicio >= janelaMs) janelas.delete(ip);
    const ip = ipDe(c);
    const janela = janelas.get(ip) ?? { inicio: agora, n: 0 };
    janelas.set(ip, janela);
    janela.n += 1;
    return janela.n <= maximo;
  };
}
