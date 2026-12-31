import { t } from "../i18n";
import { estado, horasRetencao } from "../state";
import { $, aoClicar, marca, seletorIdioma } from "../ui";
import { quadro } from "./scenes";

let timers: number[] = [];
export function pararLanding() {
  timers.forEach((id) => window.clearTimeout(id));
  timers = [];
}

export const convite: { evento: { prompt: () => Promise<void> } | null } = {
  evento: null,
};

const CAMERAS = ["push", "orbit", "pan"] as const;
const reduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function timecode() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function tique() {
  const el = document.querySelector("[data-timecode]");
  if (!el) return;
  el.textContent = timecode();
  timers.push(window.setTimeout(tique, 1000));
}

function etapa(nome: "queued" | "rendering" | "ready") {
  $(".fila-demo").dataset.etapa = nome;
  document.querySelectorAll<HTMLElement>("[data-etapa-item]").forEach((li) => {
    if (li.dataset.etapaItem === nome) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
}

function rodar(camera: string) {
  pararLanding();
  tique();
  const faixa = $(".faixa");
  faixa.dataset.cam = "";
  if (reduzido()) {
    faixa.dataset.cam = camera;
    etapa("ready");
    return;
  }
  void faixa.offsetWidth; // reinicia a animação ao repetir o mesmo preset
  faixa.dataset.cam = camera;
  etapa("queued");
  timers.push(
    window.setTimeout(() => etapa("rendering"), 800),
    window.setTimeout(() => etapa("ready"), 3200),
  );
}

const ancora = (id: string, texto: string) =>
  `<a href="#${id}" data-ancora="${id}">${texto}</a>`;

export function telaInicio() {
  const h = horasRetencao();
  const logado = Boolean(estado.usuario);
  const spec = (id: string, titulo: string, texto: string) =>
    `<article id="${id}"><h3>${titulo}</h3><p>${texto}</p></article>`;
  $("#app").innerHTML = `
  <header class="topo">${marca()}
    <span class="mono relogio" data-timecode aria-hidden="true">${timecode()}</span>
    <nav>${ancora("showcase", t("top.showcase"))}${ancora("workflow", t("top.workflow"))}${ancora("privacy", t("top.privacy"))}</nav>
    <div class="topo-acoes">${seletorIdioma()}
      ${logado ? "" : `<a class="link-entrar" href="#/entrar">${t("top.signin")}</a>`}
      <a class="btn btn-accent" href="#/criar">${t("top.open")}</a></div>
  </header>
  <main class="landing">
    <section class="hero">
      <h1>${t("hero.title")}</h1>
      <div><p>${t("hero.sub", { h })}</p>
        <div class="acoes"><a class="btn btn-accent btn-grande" href="#/criar">${t("hero.cta")}</a>
        ${convite.evento ? `<button type="button" class="btn btn-grande" data-instalar>${t("hero.install")}</button>` : ""}</div></div>
    </section>
    <section class="showcase" id="showcase" aria-label="${t("strip.label")}">
      <div class="controles" role="group" aria-label="${t("strip.label")}">
        ${CAMERAS.map((c) => `<button type="button" class="btn" data-camera="${c}" aria-pressed="${c === "push"}">${t(`cam.${c}`)}</button>`).join("")}
      </div>
      <div class="faixa" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => quadro(i)).join("")}</div>
      <div class="fila-demo mono"><i aria-hidden="true"></i><ol aria-live="polite">
        ${(["queued", "rendering", "ready"] as const).map((e) => `<li data-etapa-item="${e}">${t(`stage.${e}`, { h })}</li>`).join("")}
      </ol></div>
    </section>
    <section class="specs" aria-labelledby="specs-titulo">
      <h2 id="specs-titulo">${t("spec.title")}</h2>
      <div>${spec("workflow", t("spec.queue"), t("spec.queue.p"))}
      ${spec("formats", t("spec.formats"), t("spec.formats.p"))}
      ${spec("privacy", t("spec.purge", { h }), t("spec.purge.p"))}</div>
    </section>
    <section class="final"><h2>${t("final.title")}</h2><a class="btn btn-accent btn-grande" href="#/criar">${t("top.open")}</a></section>
  </main>
  <footer class="rodape">${marca()}<span>${t("foot.purge", { h })}</span><span>${t("foot.photos")} <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer">Unsplash</a></span></footer>`;

  aoClicar($("#app"), "[data-ancora]", (a, e) => {
    e.preventDefault(); // o hash é a rota do app
    document.getElementById(a.dataset.ancora as string)?.scrollIntoView();
  });
  aoClicar($("#app"), "[data-camera]", (btn) => {
    document
      .querySelectorAll("[data-camera]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    rodar(btn.dataset.camera as string);
  });
  aoClicar($("#app"), "[data-instalar]", async () => {
    await convite.evento?.prompt();
    convite.evento = null;
    telaInicio();
  });
  rodar("push");
}
