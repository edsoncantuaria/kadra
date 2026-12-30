import type { Context, Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { novoId } from "./auth.js";
import { stripeConfigurado, type Config } from "./config.js";
import { agora, somarDias, transacao, type Order, type User } from "./db.js";
import { PLANOS, validarPagamento, valoresPagamento } from "./domain.js";
import {
  criarSessaoCheckout,
  expirarSessao,
  verificarAssinaturaStripe,
  type DadosSessao,
} from "./stripe.js";

interface Deps {
  app: Hono;
  db: DatabaseSync;
  cfg: Config;
  fetchFn: typeof fetch;
  usuarioDaSessao: (c: Context) => User | null;
  moverCreditos: (
    userId: string,
    delta: number,
    motivo: string,
    ref?: string,
  ) => void;
}

const checkoutSchema = z.object({
  plano: z.string(),
  metodo: z.enum(["pix", "cartao", "boleto"]),
  parcelas: z.number().int().min(1).max(12).default(1),
  parcial: z.boolean().default(false),
});

const eventoSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({
    object: z.object({
      payment_status: z.string().optional(),
      amount_total: z.number().nullish(),
      currency: z.string().nullish(),
      metadata: z.record(z.string()).nullish(),
    }),
  }),
});
type Evento = z.infer<typeof eventoSchema>;

const FALHAS: Record<string, string> = {
  "checkout.session.async_payment_failed": "falhou",
  "checkout.session.expired": "expirado",
};

function pedidoPublico(o: Order) {
  const plano = PLANOS.find((p) => p.id === o.plano);
  return {
    id: o.id,
    plano: o.plano,
    planoNome: plano?.nome ?? o.plano,
    creditos: o.creditos,
    totalCentavos: o.total_centavos,
    pagoCentavos: o.pago_centavos,
    restanteCentavos: o.total_centavos - o.pago_centavos,
    metodo: o.metodo,
    parcelas: o.parcelas,
    status: o.status,
    recibo: o.recibo,
    venceEm: o.vence_em,
    criadoEm: o.criado_em,
  };
}

export function registrarCobranca(deps: Deps) {
  const { app, db, cfg, fetchFn, usuarioDaSessao, moverCreditos } = deps;

  const pedidoPorId = (id: string) =>
    db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as unknown as
      Order | undefined;

  async function abrirCheckout(
    c: Context,
    order: Order,
    tipo: DadosSessao["tipo"],
    centavos: number,
  ) {
    const sessao = await criarSessaoCheckout(fetchFn, cfg.stripeSecretKey, {
      pedidoId: order.id,
      tipo,
      centavos,
      nome: `Kadra · ${order.creditos} credits · ${order.recibo}`,
      urlBase: cfg.publicUrl || new URL(c.req.url).origin,
    });
    db.prepare("UPDATE orders SET stripe_session_id = ? WHERE id = ?").run(
      sessao.id,
      order.id,
    );
    return sessao.url;
  }

  function falhaDoProvedor(c: Context, pedidoId: string, err: unknown) {
    console.error(`stripe checkout ${pedidoId}:`, (err as Error).message);
    return c.json({ erro: "payment_provider_error" }, 502);
  }

  app.post("/api/creditos/checkout", async (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "session_expired" }, 401);
    if (!stripeConfigurado(cfg))
      return c.json({ erro: "payment_unavailable" }, 503);
    const parsed = checkoutSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ erro: "invalid_checkout" }, 400);
    const plano = PLANOS.find((p) => p.id === parsed.data.plano);
    if (!plano) return c.json({ erro: "invalid_pack" }, 400);
    const erro = validarPagamento(plano, parsed.data);
    if (erro) return c.json({ erro }, 400);
    const valores = valoresPagamento(plano, parsed.data);
    const id = novoId("ord");
    db.prepare(
      `INSERT INTO orders (id, user_id, plano, creditos, total_centavos,
        pago_centavos, inicial_centavos, metodo, parcelas, status, recibo,
        vence_em, criado_em)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, 'pendente', ?, NULL, ?)`,
    ).run(
      id,
      user.id,
      plano.id,
      plano.creditos,
      valores.total,
      valores.agora,
      parsed.data.metodo,
      parsed.data.parcelas,
      `KD-${id.slice(4, 10).toUpperCase()}`,
      agora(),
    );
    try {
      const checkoutUrl = await abrirCheckout(
        c,
        pedidoPorId(id) as Order,
        "inicial",
        valores.agora,
      );
      const pedido = pedidoPublico(pedidoPorId(id) as Order);
      return c.json({ pedido, checkoutUrl }, 201);
    } catch (err) {
      db.prepare("UPDATE orders SET status = 'falhou' WHERE id = ?").run(id);
      return falhaDoProvedor(c, id, err);
    }
  });

  app.post("/api/creditos/pedidos/:id/quitar", async (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "session_expired" }, 401);
    if (!stripeConfigurado(cfg))
      return c.json({ erro: "payment_unavailable" }, 503);
    const order = pedidoPorId(c.req.param("id"));
    if (!order || order.user_id !== user.id)
      return c.json({ erro: "order_not_found" }, 404);
    const restante = order.total_centavos - order.pago_centavos;
    if (order.status !== "parcial" || restante <= 0)
      return c.json({ erro: "nothing_due" }, 409);
    // Só um checkout aberto por vez, para não cobrar o restante em dobro.
    // A sessão anterior já concluída ou expirada recusa a chamada: tudo bem.
    if (order.stripe_session_id)
      await expirarSessao(
        fetchFn,
        cfg.stripeSecretKey,
        order.stripe_session_id,
      ).catch(() => undefined);
    try {
      const checkoutUrl = await abrirCheckout(c, order, "restante", restante);
      return c.json({ checkoutUrl });
    } catch (err) {
      return falhaDoProvedor(c, order.id, err);
    }
  });

  /** Aplica um pagamento confirmado; repetido ou fora de hora não faz nada. */
  function registrarPagamento(order: Order, sessao: Evento["data"]["object"]) {
    const tipo = sessao.metadata?.kind;
    const esperado =
      tipo === "inicial" && order.pago_centavos === 0
        ? order.inicial_centavos
        : tipo === "restante" && order.status === "parcial"
          ? order.total_centavos - order.pago_centavos
          : null;
    if (esperado === null) return;
    if (sessao.amount_total !== esperado || sessao.currency !== "brl") {
      console.error(`stripe webhook ${order.id}: amount mismatch (${tipo})`);
      return;
    }
    const pago = order.pago_centavos + esperado;
    const quitado = pago >= order.total_centavos;
    db.prepare(
      "UPDATE orders SET pago_centavos = ?, status = ?, vence_em = ? WHERE id = ?",
    ).run(
      pago,
      quitado ? "pago" : "parcial",
      quitado ? null : somarDias(agora(), 7),
      order.id,
    );
    if (quitado)
      moverCreditos(
        order.user_id,
        order.creditos,
        `plano-${order.plano}`,
        order.id,
      );
  }

  function processar(evento: Evento) {
    const sessao = evento.data.object;
    const order = pedidoPorId(sessao.metadata?.order_id ?? "");
    if (!order) return;
    const pago =
      evento.type === "checkout.session.async_payment_succeeded" ||
      (evento.type === "checkout.session.completed" &&
        sessao.payment_status === "paid");
    if (pago) return registrarPagamento(order, sessao);
    const falha = FALHAS[evento.type];
    if (falha && order.status === "pendente")
      db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(
        falha,
        order.id,
      );
  }

  app.post("/api/webhooks/stripe", async (c) => {
    const corpo = await c.req.text();
    const assinado =
      stripeConfigurado(cfg) &&
      verificarAssinaturaStripe(
        c.req.header("stripe-signature"),
        corpo,
        cfg.stripeWebhookSecret,
      );
    if (!assinado) return c.json({ erro: "invalid_signature" }, 401);
    let json: unknown;
    try {
      json = JSON.parse(corpo);
    } catch {
      return c.json({ erro: "invalid_event" }, 400);
    }
    const evento = eventoSchema.safeParse(json);
    // Outros tipos de evento têm outro formato: confirma e ignora.
    if (!evento.success) return c.json({ ok: true, ignorado: true });
    // Marca e efeito na mesma transação: se falhar, a Stripe reenvia.
    transacao(db, () => {
      const novo = db
        .prepare(
          "INSERT OR IGNORE INTO stripe_events (id, criado_em) VALUES (?, ?)",
        )
        .run(evento.data.id, agora());
      if (novo.changes) processar(evento.data);
    });
    return c.json({ ok: true });
  });

  app.get("/api/creditos", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "session_expired" }, 401);
    const pedidos = db
      .prepare(
        "SELECT * FROM orders WHERE user_id = ? ORDER BY criado_em DESC LIMIT 50",
      )
      .all(user.id) as unknown as Order[];
    const extrato = db
      .prepare(
        "SELECT delta, motivo, ref, criado_em FROM credit_ledger WHERE user_id = ? ORDER BY criado_em DESC LIMIT 50",
      )
      .all(user.id);
    return c.json({
      creditos: user.creditos,
      pedidos: pedidos.map(pedidoPublico),
      extrato,
    });
  });
}
