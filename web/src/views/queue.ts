import { erroTexto, t } from "../i18n";
import { pendentesOffline } from "../offline";
import { emAndamento, estado, postar, substituirJob, type Job } from "../state";
import { $, aoClicar, confirmar, esc, toast } from "../ui";
import { atualizarShell, cabecalho, shell } from "./shell";

const ABAS = {
  all: () => true,
  active: emAndamento,
  done: (j: Job) => j.status === "pronto",
  failed: (j: Job) => j.status === "erro" || j.status === "cancelado",
};
let aba: keyof typeof ABAS = "all";

const porcento = (j: Job) => (emAndamento(j) ? ` · ${j.progresso}%` : "");

function linha(j: Job) {
  const botao = (atributo: string, texto: string, classe = "") =>
    `<button type="button" class="btn ${classe}" ${atributo}="${j.id}">${texto}</button>`;
  return `<article class="job" data-job="${j.id}">
    ${j.temFoto ? `<img src="/api/jobs/${j.id}/arquivo/poster" alt="" />` : "<span></span>"}
    <div><h2>${esc(j.prompt)}</h2>
      <p class="mono">${esc(estado.cfg?.modelos.find((m) => m.id === j.modelo)?.nome ?? j.modelo)} · ${esc(j.formato)} · ${j.duracao}s · ${t("account.balance", { n: j.custo })}</p>
      <p class="status ${j.status}"><i></i><span>${t(`status.${j.status}` as "status.pronto")}</span><span class="mono" data-pct>${porcento(j)}</span></p>
      ${j.erro ? `<p class="erro-campo">${esc(erroTexto(j.erro))}</p>` : ""}
      ${emAndamento(j) ? `<div class="progresso" role="progressbar" aria-label="${t("queue.progress")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${j.progresso}"><i style="transform:scaleX(${j.progresso / 100})"></i></div>` : ""}
    </div>
    <div class="job-acoes">
      ${j.status === "pronto" ? botao("data-abrir", t("queue.open"), "btn-accent") : ""}
      ${emAndamento(j) ? botao("data-cancelar", t("queue.cancel")) : botao("data-repetir", t("queue.again"))}
    </div></article>`;
}

export async function repetir(id: string) {
  try {
    const { job } = await postar<{ job: Job }>(`/api/jobs/${id}/repetir`);
    substituirJob(job);
    if (estado.usuario) estado.usuario.creditos -= job.custo;
    toast(t("toast.queued"));
    if (location.hash === "#/fila") estado.aoAtualizar();
    else location.hash = "#/fila";
  } catch (err) {
    toast((err as Error).message, true);
  }
}

export function telaFila() {
  const main = shell("fila");
  const offline = pendentesOffline();
  main.innerHTML = `${cabecalho(t("queue.title"), t("queue.sub"))}
    ${offline ? `<p class="aviso">${t("queue.offline", { n: offline })}</p>` : ""}
    <div class="abas" role="group" aria-label="${t("queue.title")}">
      ${Object.keys(ABAS)
        .map(
          (k) =>
            `<button type="button" data-aba="${k}" aria-pressed="${k === aba}">${t(`queue.${k as keyof typeof ABAS}`)}</button>`,
        )
        .join("")}
    </div><div class="jobs"></div>`;
  let assinatura = "";
  const pintar = () => {
    atualizarShell();
    const lista = estado.jobs.filter(
      (j) => j.status !== "expirado" && ABAS[aba](j),
    );
    const nova = `${aba}|${lista.map((j) => j.id + j.status).join()}`;
    if (nova === assinatura) {
      // Só o progresso mudou: não recria botões nem perde o foco.
      for (const j of lista) {
        const el = $(`[data-job="${j.id}"]`, main);
        $("[data-pct]", el).textContent = porcento(j);
        const barra = el.querySelector<HTMLElement>(".progresso");
        if (!barra) continue;
        barra.setAttribute("aria-valuenow", String(j.progresso));
        $("i", barra).style.transform = `scaleX(${j.progresso / 100})`;
      }
      return;
    }
    assinatura = nova;
    const alvo = $(".jobs", main);
    alvo.innerHTML = lista.length
      ? lista.map(linha).join("")
      : `<div class="vazio-estado"><strong>${t("queue.empty")}</strong><a class="btn btn-accent" href="#/criar">${t("create.submit")}</a></div>`;
    aoClicar(alvo, "[data-abrir]", (b) => {
      estado.abrirCena = b.dataset.abrir as string;
      location.hash = "#/biblioteca";
    });
    aoClicar(alvo, "[data-repetir]", (b) => {
      b.disabled = true;
      void repetir(b.dataset.repetir as string).finally(
        () => (b.disabled = false),
      );
    });
    aoClicar(alvo, "[data-cancelar]", (b) =>
      confirmar(
        t("cancel.title"),
        t("cancel.body"),
        t("cancel.confirm"),
        async () => {
          const { job } = await postar<{ job: Job }>(
            `/api/jobs/${b.dataset.cancelar}/cancelar`,
          );
          substituirJob(job);
          if (estado.usuario) estado.usuario.creditos += job.custo;
          pintar();
          return t("toast.canceled");
        },
      ),
    );
  };
  aoClicar(main, "[data-aba]", (b) => {
    aba = b.dataset.aba as keyof typeof ABAS;
    main
      .querySelectorAll("[data-aba]")
      .forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    pintar();
  });
  estado.aoAtualizar = pintar;
  pintar();
}
