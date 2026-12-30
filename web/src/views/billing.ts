import { locale, t, tOu } from "../i18n";
import {
  api,
  estado,
  postar,
  reais,
  SALDO_BAIXO,
  type Pedido,
  type Plano,
} from "../state";
import {
  $,
  abrirModal,
  aoClicar,
  comboHtml,
  esc,
  fecharModal,
  ligarCombos,
  toast,
  valorCombo,
} from "../ui";
import { atualizarShell, cabecalho, shell } from "./shell";

const nomePacote = (id: string) => tOu(`pack.${id}`, id);
const data = (iso: string) => new Date(iso).toLocaleDateString(locale());
const forma = (p: Pedido) =>
  p.metodo === "cartao"
    ? `${t("pay.cartao")} ${p.parcelas}x`
    : tOu(`pay.${p.metodo}`, p.metodo);
const SITUACAO = {
  pendente: "bill.pending",
  parcial: "bill.partial",
  pago: "bill.paid",
  falhou: "bill.failed",
  expirado: "bill.expired",
} as const;
const situacao = (p: Pedido) => t(SITUACAO[p.status]);
const restante = (p: Pedido) =>
  `${reais(p.restanteCentavos)}${p.venceEm ? ` · ${data(p.venceEm)}` : ""}`;

/** Aviso da volta do Checkout (`?billing=ok|cancel`), mostrado uma vez. */
function avisarRetorno() {
  const url = new URL(location.href);
  const retorno = url.searchParams.get("billing");
  if (!retorno) return;
  url.searchParams.delete("billing");
  history.replaceState(null, "", url);
  if (retorno === "ok") toast(t("toast.payment.ok"));
  if (retorno === "cancel") toast(t("toast.payment.cancel"));
}

export async function telaCreditos() {
  const main = shell("creditos");
  estado.aoAtualizar = atualizarShell;
  const titulo = cabecalho(t("bill.title"));
  main.innerHTML = titulo;
  let pedidos: Pedido[];
  try {
    const r = await api<{ creditos: number; pedidos: Pedido[] }>(
      "/api/creditos",
    );
    pedidos = r.pedidos;
    if (estado.usuario) estado.usuario.creditos = r.creditos;
  } catch (err) {
    return toast((err as Error).message, true);
  }
  if (!main.isConnected) return; // a rota mudou durante a carga
  atualizarShell();
  avisarRetorno();
  const saldo = estado.usuario?.creditos ?? 0;
  const disponivel = estado.cfg?.pagamentoDisponivel === true;
  const travado = disponivel ? "" : "disabled";
  main.innerHTML = `${titulo}
    <p class="saldo"><strong class="mono">${saldo}</strong> ${t("bill.balance")}
      ${saldo < SALDO_BAIXO ? `<span class="aviso-saldo">${t("account.low")}</span>` : ""}</p>
    <section><h2>${t("bill.buy")}</h2>
      ${disponivel ? "" : `<p class="aviso" role="status">${t("bill.unavailable")}</p>`}<ul class="pacotes">
      ${(estado.cfg?.planos ?? [])
        .map(
          (p) =>
            `<li><span>${nomePacote(p.id)}</span><span class="mono">${t("account.balance", { n: p.creditos })}</span><span class="mono">${reais(p.precoCentavos)}</span><button type="button" class="btn btn-accent" data-pacote="${p.id}" ${travado}>${t("bill.buy")}</button></li>`,
        )
        .join("")}</ul></section>
    <section><h2>${t("bill.history")}</h2>
      ${
        pedidos.length
          ? `<div class="rolagem" tabindex="0" role="region" aria-label="${t("bill.history")}"><table><thead><tr>${(["receipt.n", "pack", "total", "method", "status", "actions"] as const).map((c) => `<th>${t(`bill.${c}`)}</th>`).join("")}</tr></thead><tbody>
        ${pedidos
          .map(
            (p) =>
              `<tr><td class="mono">${esc(p.recibo)}</td><td>${nomePacote(p.plano)}</td>
              <td class="mono">${reais(p.totalCentavos)}${p.status === "parcial" ? `<small>${t("bill.due")}: ${restante(p)}</small>` : ""}</td>
              <td>${forma(p)}</td><td class="${p.status}">${situacao(p)}</td>
              <td><button type="button" class="btn" data-recibo="${p.id}">${t("bill.receipt.n")}</button>
              ${p.status === "parcial" ? `<button type="button" class="btn btn-accent" data-quitar="${p.id}" ${travado}>${t("bill.payrest")}</button>` : ""}</td></tr>`,
          )
          .join("")}</tbody></table></div>`
          : `<p class="apoio">${t("bill.none")}</p>`
      }</section>`;
  aoClicar(main, "[data-pacote]", (b) => {
    const plano = estado.cfg?.planos.find((p) => p.id === b.dataset.pacote);
    if (plano) abrirCheckout(plano);
  });
  aoClicar(main, "[data-recibo]", (b) => {
    const pedido = pedidos.find((p) => p.id === b.dataset.recibo);
    if (pedido) abrirRecibo(pedido);
  });
  aoClicar(main, "[data-quitar]", (b) => {
    irAoCheckout(
      b,
      () => postar(`/api/creditos/pedidos/${b.dataset.quitar}/quitar`),
      (erro) => toast(erro, true),
    );
  });
}

type PedirCheckout = () => Promise<{ checkoutUrl: string }>;

async function redirecionar(
  botao: HTMLButtonElement,
  pedir: PedirCheckout,
  aoFalhar: (erro: string) => void,
  cancelado = () => false,
) {
  botao.disabled = true;
  try {
    const { checkoutUrl } = await pedir();
    if (!cancelado()) location.assign(checkoutUrl);
  } catch (err) {
    botao.disabled = false;
    aoFalhar((err as Error).message);
  }
}

/** Em modo de teste da Stripe, o pedido só é criado após a confirmação. */
function irAoCheckout(
  botao: HTMLButtonElement,
  pedir: PedirCheckout,
  aoFalhar: (erro: string) => void,
) {
  if (!estado.cfg?.stripeModoTeste)
    return void redirecionar(botao, pedir, aoFalhar);
  const cartao = (numero: string) =>
    `<code class="mono cartao">${numero}</code>`;
  const d = abrirModal(
    t("sim.title"),
    `<p class="apoio">${t("sim.body")}</p>
     <p>${t("sim.approve", { card: cartao("4242 4242 4242 4242") })}</p>
     <p>${t("sim.decline", { card: cartao("4000 0000 0000 0002") })}</p>
     <p class="erro-campo" role="alert"></p>
     <div class="acoes">
       <button type="button" class="btn" data-cancelar autofocus>${t("sim.cancel")}</button>
       <button type="button" class="btn btn-accent" data-seguir>${t("sim.continue")}</button></div>`,
  );
  aoClicar(d, "[data-cancelar]", fecharModal);
  aoClicar(d, "[data-seguir]", (seguir) => {
    void redirecionar(
      seguir,
      pedir,
      (erro) => ($(".erro-campo", d).textContent = erro),
      // Fechado durante o pedido: a pessoa desistiu, não navegar.
      () => !d.isConnected,
    );
  });
}

const linha = (rotulo: string, valor: string | number) =>
  `<div><dt>${rotulo}</dt><dd class="mono">${valor}</dd></div>`;

function abrirRecibo(p: Pedido) {
  const d = abrirModal(
    `${t("bill.receipt.n")} ${esc(p.recibo)}`,
    `<dl class="ficha">${linha(t("bill.pack"), nomePacote(p.plano))}
      ${linha(t("pay.released"), p.creditos)}
      ${linha(t("bill.total"), reais(p.totalCentavos))}
      ${linha(t("bill.paidnow"), reais(p.pagoCentavos))}
      ${p.status === "parcial" ? linha(t("bill.due"), restante(p)) : ""}
      ${linha(t("bill.method"), forma(p))}
      ${linha(t("bill.status"), situacao(p))}</dl>
     <button type="button" class="btn" data-imprimir>${t("bill.print")}</button>`,
  );
  aoClicar(d, "[data-imprimir]", () => window.print());
}

function abrirCheckout(plano: Plano) {
  let metodo = "pix";
  let parcial = false;
  const parcelas = Array.from({ length: 12 }, (_, i) => i + 1)
    .filter((n) => n === 1 || plano.precoCentavos / n >= 500)
    .map((n) => ({
      valor: String(n),
      rotulo: `${n}x ${reais(Math.ceil(plano.precoCentavos / n))}`,
    }));
  const d = abrirModal(
    `${nomePacote(plano.id)} · ${t("account.balance", { n: plano.creditos })}`,
    `<div class="abas" role="group" aria-label="${t("bill.method")}">
      ${(["pix", "cartao", "boleto"] as const).map((m) => `<button type="button" data-metodo="${m}" aria-pressed="${m === metodo}">${t(`pay.${m}`)}</button>`).join("")}</div>
     <div data-parcelas hidden>${comboHtml("parcelas", t("pay.installments"), parcelas, "1")}</div>
     <div class="alternar"><div><strong>${t("pay.half")}</strong><small>${t("pay.half.p")}</small></div>
       <button type="button" role="switch" aria-checked="false" aria-label="${t("pay.half")}" data-metade></button></div>
     <dl class="ficha" data-resumo></dl>
     <p class="erro-campo" role="alert"></p>
     <button type="button" class="btn btn-accent btn-grande" data-confirmar>${t("pay.confirm")}</button>`,
  );
  const nParcelas = () =>
    metodo === "cartao" ? Number(valorCombo("parcelas")) : 1;
  const resumo = () => {
    const agora = parcial
      ? Math.ceil(plano.precoCentavos / 2)
      : plano.precoCentavos;
    const n = nParcelas();
    $("[data-resumo]", d).innerHTML = `
      ${linha(t("bill.total"), reais(plano.precoCentavos))}
      ${linha(t("pay.now"), n > 1 ? `${n}x ${reais(Math.ceil(agora / n))}` : reais(agora))}
      ${parcial ? linha(t("pay.later"), reais(plano.precoCentavos - agora)) : ""}
      ${linha(t("pay.released"), plano.creditos)}`;
  };
  ligarCombos(d, resumo);
  aoClicar(d, "[data-metodo]", (b) => {
    metodo = b.dataset.metodo as string;
    d.querySelectorAll("[data-metodo]").forEach((o) =>
      o.setAttribute("aria-pressed", String(o === b)),
    );
    $("[data-parcelas]", d).hidden = metodo !== "cartao";
    resumo();
  });
  aoClicar(d, "[data-metade]", (b) => {
    parcial = !parcial;
    b.setAttribute("aria-checked", String(parcial));
    resumo();
  });
  aoClicar(d, "[data-confirmar]", (b) => {
    // Lido agora: o pop-up de simulação substitui este modal.
    const pedido = {
      plano: plano.id,
      metodo,
      parcelas: nParcelas(),
      parcial,
    };
    irAoCheckout(
      b,
      () => postar("/api/creditos/checkout", pedido),
      (erro) => ($(".erro-campo", d).textContent = erro),
    );
  });
  resumo();
}
