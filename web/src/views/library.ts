import { locale, t } from "../i18n";
import { api, estado, horasRestantes, horasRetencao, type Job } from "../state";
import { $, abrirModal, aoClicar, confirmar, esc, icone } from "../ui";
import { repetir } from "./queue";
import { compartilhar } from "./share";
import { atualizarShell, cabecalho, shell } from "./shell";

let formato = "all";
let busca = "";

const arquivo = (j: Job, tipo: "poster" | "resultado") =>
  `/api/jobs/${j.id}/arquivo/${tipo}`;

const meta = (j: Job) =>
  `${esc(j.formato)} · ${j.duracao}s · ${new Date(j.criadoEm).toLocaleDateString(locale())} · ${t("lib.left", { h: horasRestantes(j.expiraEm) })}`;

const acoes = (j: Job) =>
  `<a class="btn" href="${arquivo(j, "resultado")}?baixar=1" download>${icone("download")}${t("lib.download")}</a>
   <button type="button" class="btn" data-share="${j.id}">${icone("share")}${t("lib.share")}</button>
   <button type="button" class="btn btn-texto-perigo" data-delete="${j.id}">${icone("trash")}${t("lib.delete")}</button>`;

function ligarAcoes(raiz: ParentNode) {
  aoClicar(raiz, "[data-share]", (b) => {
    void compartilhar(b.dataset.share as string);
  });
  aoClicar(raiz, "[data-delete]", (b) =>
    confirmar(t("del.title"), t("del.body"), t("del.confirm"), async () => {
      await api(`/api/jobs/${b.dataset.delete}`, { method: "DELETE" });
      estado.jobs = estado.jobs.filter((j) => j.id !== b.dataset.delete);
      estado.aoAtualizar();
      return t("toast.deleted");
    }),
  );
}

function abrirCena(j: Job) {
  const d = abrirModal(
    esc(j.prompt),
    `<p class="mono apoio">${meta(j)}</p>
     <video src="${arquivo(j, "resultado")}" poster="${arquivo(j, "poster")}" controls loop playsinline></video>
     <div class="acoes">${acoes(j)}<button type="button" class="btn" data-again>${t("queue.again")}</button></div>`,
    { largo: true },
  );
  ligarAcoes(d);
  aoClicar(d, "[data-again]", (b) => {
    b.disabled = true;
    void repetir(j.id).finally(() => (b.disabled = false));
  });
}

const cartao = (j: Job) =>
  `<article class="cena" data-cena="${j.id}">
    <button type="button" class="midia" data-ver="${j.id}" aria-label="${esc(j.formato)} · ${t("lib.watch")}: ${esc(j.prompt)}">
      <img src="${arquivo(j, "poster")}" alt="" loading="lazy" />
      <video src="${arquivo(j, "resultado")}" muted loop playsinline preload="none"></video>
      <span class="selo mono">${esc(j.formato)}</span></button>
    <h2>${esc(j.prompt)}</h2><p class="mono">${meta(j)}</p>
    <div class="acoes">${acoes(j)}</div></article>`;

export function telaBiblioteca() {
  const main = shell("biblioteca");
  main.innerHTML = `${cabecalho(t("lib.title"), t("lib.sub", { h: horasRetencao() }))}
    <div class="ferramentas">
      <label class="busca">${icone("search")}<input type="search" id="busca" placeholder="${t("lib.search")}" aria-label="${t("lib.search")}" value="${esc(busca)}" /></label>
      <div class="abas" role="group" aria-label="${t("lib.format")}">
        ${["all", "9:16", "16:9", "1:1"].map((f) => `<button type="button" data-formato="${f}" aria-pressed="${f === formato}">${f === "all" ? t("lib.all") : f}</button>`).join("")}
      </div></div><div class="grade"></div>`;
  let assinatura: string | null = null;
  const pintar = () => {
    atualizarShell();
    const lista = estado.jobs.filter(
      (j) =>
        j.status === "pronto" &&
        (formato === "all" || j.formato === formato) &&
        j.prompt.toLowerCase().includes(busca.toLowerCase()),
    );
    const nova = lista.map((j) => j.id).join();
    if (nova === assinatura) return;
    assinatura = nova;
    const grade = $(".grade", main);
    grade.innerHTML = lista.length
      ? lista.map(cartao).join("")
      : `<div class="vazio-estado"><strong>${t("lib.empty")}</strong><a class="btn btn-accent" href="#/criar">${t("create.submit")}</a></div>`;
    ligarAcoes(grade);
    aoClicar(grade, "[data-ver]", (b) => {
      const job = estado.jobs.find((j) => j.id === b.dataset.ver);
      if (job) abrirCena(job);
    });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    grade.querySelectorAll<HTMLElement>(".midia").forEach((m) => {
      const video = $<HTMLVideoElement>("video", m);
      m.addEventListener("mouseenter", () => {
        void video.play().catch(() => undefined);
      });
      m.addEventListener("mouseleave", () => video.pause());
    });
  };
  $<HTMLInputElement>("#busca").addEventListener("input", (e) => {
    busca = (e.target as HTMLInputElement).value;
    pintar();
  });
  aoClicar(main, "[data-formato]", (b) => {
    formato = b.dataset.formato as string;
    main
      .querySelectorAll("[data-formato]")
      .forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    pintar();
  });
  estado.aoAtualizar = pintar;
  pintar();
  const pedida = estado.jobs.find((j) => j.id === estado.abrirCena);
  estado.abrirCena = null;
  if (pedida) abrirCena(pedida);
}
