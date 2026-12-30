import { t } from "../i18n";
import { emAndamento, estado, postar, SALDO_BAIXO } from "../state";
import {
  $,
  aoClicar,
  esc,
  icone,
  marca,
  seletorIdioma,
  travarRolagem,
} from "../ui";

const NAV = [
  ["criar", "create"],
  ["fila", "queue"],
  ["biblioteca", "library"],
] as const;

const links = (rota: string) =>
  NAV.map(
    ([hash, nome]) =>
      `<a href="#/${hash}" ${rota === hash ? 'aria-current="page"' : ""}>${icone(nome)}<span>${t(`nav.${nome}`)}</span>${nome === "queue" ? '<b class="badge mono" data-ativos hidden></b>' : ""}</a>`,
  ).join("");

const avatar = () => {
  const inicial = esc((estado.usuario?.nome ?? "?").charAt(0).toUpperCase());
  return `<button type="button" class="avatar" popovertarget="conta-menu" aria-label="${t("account.menu")}">${inicial}<i class="alerta-saldo" data-saldo-baixo hidden></i></button>`;
};

export function atualizarShell() {
  const n = estado.jobs.filter(emAndamento).length;
  document.querySelectorAll<HTMLElement>("[data-ativos]").forEach((el) => {
    el.textContent = String(n);
    el.hidden = n === 0;
  });
  const saldo = estado.usuario?.creditos ?? 0;
  document
    .querySelectorAll<HTMLElement>("[data-saldo-baixo]")
    .forEach((el) => (el.hidden = saldo >= SALDO_BAIXO));
  document
    .querySelectorAll("[data-saldo]")
    .forEach((el) => (el.textContent = t("account.balance", { n: saldo })));
}

/** Monta trilho, barra móvel e menu da conta; devolve a área de conteúdo. */
export function shell(rota: string): HTMLElement {
  $("#app").innerHTML = `<div class="studio">
    <aside class="trilho">${marca()}<nav aria-label="${t("nav.main")}">${links(rota)}</nav>${avatar()}</aside>
    <header class="topo-movel">${marca()}${avatar()}</header>
    <main class="conteudo"></main>
    <nav class="barra" aria-label="${t("nav.main")}">${links(rota)}</nav>
    <div id="conta-menu" popover>
      <strong>${esc(estado.usuario?.nome ?? "")}</strong>
      <small>${esc(estado.usuario?.email ?? "")}</small>
      <span class="mono" data-saldo></span>
      <span class="aviso-saldo" data-saldo-baixo hidden>${t("account.low")}</span>
      <a href="#/creditos">${icone("card")}${t("account.billing")}</a>
      <button type="button" data-sair>${icone("exit")}${t("account.signout")}</button>
      ${seletorIdioma()}
    </div></div>`;
  const menu = $("#conta-menu");
  menu.addEventListener("toggle", (e) =>
    travarRolagem((e as ToggleEvent).newState === "open"),
  );
  menu.querySelector("a")?.addEventListener("click", () => menu.hidePopover());
  aoClicar(menu, "[data-sair]", async () => {
    await postar("/api/auth/sair").catch(() => undefined);
    // A lista em cache do service worker não pode sobrar para outra conta.
    await window.caches?.open("kadra-v2").then((c) => c.delete("/api/jobs"));
    estado.usuario = null;
    estado.jobs = [];
    travarRolagem(false);
    location.hash = "#/";
  });
  atualizarShell();
  return $(".conteudo");
}

export const cabecalho = (titulo: string, apoio = "") =>
  `<div class="cabecalho"><h1>${titulo}</h1>${apoio ? `<p class="apoio">${apoio}</p>` : ""}</div>
  ${navigator.onLine ? "" : `<p class="aviso" role="status">${t("offline.banner")}</p>`}`;
