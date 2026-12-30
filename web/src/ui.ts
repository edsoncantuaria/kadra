import { createMorph } from "morphicons/dom";
import { IDIOMAS, idioma, t } from "./i18n";

export function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );
}

export const $ = <T extends Element = HTMLElement>(
  seletor: string,
  raiz: ParentNode = document,
) => raiz.querySelector(seletor) as T;

export function aoClicar(
  raiz: ParentNode,
  seletor: string,
  fn: (el: HTMLButtonElement, e: Event) => void,
) {
  raiz
    .querySelectorAll<HTMLButtonElement>(seletor)
    .forEach((el) => el.addEventListener("click", (e) => fn(el, e)));
}

/* Família única de ícones: traço 1.6 em grade 24. */
const ICONES = {
  create: "M4 5h16v14H4zM12 9v6M9 12h6",
  queue: "M4 6h16M4 12h16M4 18h10",
  library: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  card: "M3 6h18v12H3zM3 10h18M7 14h4",
  exit: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  download: "M12 4v11M8 11l4 4 4-4M5 20h14",
  share: "M10 14L20 4M14 4h6v6M18 14v6H4V6h6",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  upload: "M12 16V5M8 9l4-4 4 4M5 20h14",
  search: "M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20",
  play: "M8 5l11 7-11 7z",
  close: "M6 6l12 12M18 6L6 18",
};
export const icone = (nome: keyof typeof ICONES) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[nome]}"/></svg>`;

export const marca = () =>
  `<a class="marca" href="#/" aria-label="${t("brand.home")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><path d="M9 7v10M15 7l-6 5 6 5"/></svg><span>Kadra</span></a>`;

export const seletorIdioma = () =>
  `<div class="idiomas" role="group" aria-label="${t("top.lang")}">${IDIOMAS.map(
    (i) =>
      `<button type="button" data-lang="${i}" aria-pressed="${i === idioma()}">${i.toUpperCase()}</button>`,
  ).join("")}</div>`;

export function toast(mensagem: string, erro = false) {
  // Com modal aberto o resto da página fica inerte: o aviso entra no diálogo.
  const root = $("dialog[open] .toasts") ?? $("#toasts");
  const el = document.createElement("div");
  el.className = `toast${erro ? " erro" : ""}`;
  el.textContent = mensagem;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

export const travarRolagem = (travar: boolean) => {
  document.body.style.overflow = travar ? "hidden" : "";
};

export function fecharModal() {
  document.querySelector("#modal-root dialog")?.remove();
  travarRolagem(false);
}

export function abrirModal(
  titulo: string,
  corpo: string,
  opcoes: { largo?: boolean; alerta?: boolean } = {},
): HTMLDialogElement {
  fecharModal();
  const d = document.createElement("dialog");
  d.className = opcoes.largo ? "largo" : "";
  if (opcoes.alerta) d.setAttribute("role", "alertdialog");
  d.setAttribute("aria-labelledby", "modal-titulo");
  d.innerHTML = `<div class="modal"><div class="modal-topo"><h2 id="modal-titulo">${titulo}</h2>
    <button type="button" class="btn btn-icone" data-fechar aria-label="${t("close")}">${icone("close")}</button></div>
    ${corpo}<div class="toasts" aria-live="polite"></div></div>`;
  $("#modal-root").append(d);
  d.addEventListener("click", (e) => {
    if (e.target === d) fecharModal();
  });
  d.addEventListener("close", () => {
    d.remove();
    if (!document.querySelector("#modal-root dialog")) travarRolagem(false);
  });
  aoClicar(d, "[data-fechar]", fecharModal);
  d.showModal();
  travarRolagem(true);
  return d;
}

export function confirmar(
  titulo: string,
  corpo: string,
  acao: string,
  /** Devolve o aviso de sucesso, exibido depois que o modal fecha. */
  fazer: () => Promise<string>,
) {
  const d = abrirModal(
    titulo,
    `<p class="apoio">${corpo}</p><div class="acoes">
      <button type="button" class="btn" data-fechar autofocus>${t("back")}</button>
      <button type="button" class="btn btn-perigo" data-sim>${acao}</button></div>`,
    { alerta: true },
  );
  aoClicar(d, "[data-fechar]", fecharModal);
  aoClicar(d, "[data-sim]", async (b) => {
    b.disabled = true;
    try {
      const aviso = await fazer();
      fecharModal();
      toast(aviso);
    } catch (err) {
      b.disabled = false;
      toast((err as Error).message, true);
    }
  });
}

/* ---------- combobox próprio ---------- */
export interface OpcaoCombo {
  valor: string;
  rotulo: string;
  detalhe?: string;
}
/* Chevron de estado (fechado/aberto) com morph de mola na cor do sistema. */
const CHEVRON_FECHADO = "M6 9l6 6 6-6";
const CHEVRON_ABERTO = "M6 15l6-6 6 6";
const fechadores = new WeakMap<Element, () => void>();

export function comboHtml(
  id: string,
  rotulo: string,
  opcoes: OpcaoCombo[],
  valor: string,
): string {
  const atual = opcoes.find((o) => o.valor === valor) ?? opcoes[0];
  return `<div class="campo"><span class="rotulo" id="rotulo-${id}">${rotulo}</span>
    <div class="combo" data-combo="${id}" data-valor="${esc(atual.valor)}">
    <button type="button" id="combo-${id}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="rotulo-${id} combo-${id}"><span data-combo-rotulo>${esc(atual.rotulo)}</span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${CHEVRON_FECHADO}"/></svg></button>
    <div class="combo-lista" role="listbox" aria-labelledby="rotulo-${id}" hidden>${opcoes
      .map(
        (o) =>
          `<button type="button" role="option" aria-selected="${o.valor === atual.valor}" data-valor="${esc(o.valor)}"><span data-nome>${esc(o.rotulo)}</span>${o.detalhe ? `<small>${esc(o.detalhe)}</small>` : ""}</button>`,
      )
      .join("")}</div></div></div>`;
}

export function ligarCombos(
  raiz: ParentNode,
  aoMudar: (id: string, valor: string) => void,
) {
  raiz.querySelectorAll<HTMLElement>("[data-combo]").forEach((combo) => {
    const botao = $<HTMLButtonElement>(":scope > button", combo);
    const lista = $(".combo-lista", combo);
    const morph = createMorph(
      $<SVGPathElement>("path", botao),
      CHEVRON_FECHADO,
      { reducedMotion: "user", strokeWidth: 1.6 },
    );
    const abrir = (sim: boolean) => {
      if (lista.hidden !== sim) return;
      lista.hidden = !sim;
      botao.setAttribute("aria-expanded", String(sim));
      morph.morphTo(sim ? CHEVRON_ABERTO : CHEVRON_FECHADO);
    };
    fechadores.set(combo, () => abrir(false));
    botao.addEventListener("click", () => abrir(lista.hidden));
    combo.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || lista.hidden) return;
      e.preventDefault();
      abrir(false);
      botao.focus();
    });
    aoClicar(lista, "button", (op) => {
      combo.dataset.valor = op.dataset.valor;
      $("[data-combo-rotulo]", botao).textContent = $(
        "[data-nome]",
        op,
      ).textContent;
      lista
        .querySelectorAll("button")
        .forEach((b) => b.setAttribute("aria-selected", String(b === op)));
      abrir(false);
      botao.focus();
      aoMudar(combo.dataset.combo as string, op.dataset.valor as string);
    });
  });
}

document.addEventListener("click", (e) => {
  document.querySelectorAll(".combo").forEach((c) => {
    if (!c.contains(e.target as Node)) fechadores.get(c)?.();
  });
});

export const valorCombo = (id: string) =>
  document.querySelector<HTMLElement>(`[data-combo="${id}"]`)?.dataset.valor ??
  "";
