import { erroTexto, t, tOu } from "../i18n";
import { enviarJob, guardarOffline, type DadosJob } from "../offline";
import { estado } from "../state";
import { $, aoClicar, comboHtml, esc, icone, ligarCombos, toast } from "../ui";
import { atualizarShell, cabecalho, shell } from "./shell";

const PADRAO = {
  prompt: "",
  modelo: "",
  formato: "9:16",
  duracao: "5",
  movimento: "aproximar",
};
/* O rascunho sobrevive à troca de idioma; zera após o envio. */
let rascunho = { ...PADRAO };
let foto: File | null = null;
let video: File | null = null;
let videoDuracao = 0;

const MOVIMENTOS = [
  "aproximar",
  "afastar",
  "panoramica",
  "orbitar",
  "fixo",
] as const;

const drop = (
  tipo: "foto" | "video",
  accept: string,
  chave: "image" | "motion",
) =>
  `<div class="campo"><span class="rotulo">${t(`create.${chave}`)}</span>
    <button type="button" class="drop" id="drop-${tipo}">
      <span class="vazio">${icone("upload")}<strong>${t(`create.${chave}.add`)}</strong><small>${t(`create.${chave}.hint`)}</small></span>
    </button><input type="file" id="input-${tipo}" accept="${accept}" hidden /></div>`;

export function telaCriar() {
  const modelos = estado.cfg?.modelos ?? [];
  rascunho.modelo ||= modelos[0]?.id ?? "";
  const main = shell("criar");
  main.innerHTML = `${cabecalho(t("create.title"))}
  <form id="form-criar" class="criar" novalidate>
    <section class="bloco"><h2>${t("create.source")}</h2>
      ${drop("foto", "image/jpeg,image/png,image/webp", "image")}
      ${drop("video", "video/mp4,video/webm,video/quicktime", "motion")}
    </section>
    <section class="bloco"><h2>${t("create.scene")}</h2>
      <div class="campo"><label for="prompt">${t("create.prompt")}</label>
        <textarea id="prompt" maxlength="500" placeholder="${esc(t("create.prompt.ph"))}">${esc(rascunho.prompt)}</textarea></div>
      <div class="presets" role="group" aria-label="${t("create.presets")}">
        ${(["preset.1", "preset.2", "preset.3"] as const).map((p) => `<button type="button" class="chip" data-preset="${esc(t(p))}">${t(p)}</button>`).join("")}</div>
      <div class="parametros">
        ${comboHtml(
          "modelo",
          t("create.model"),
          modelos.map((m) => ({
            valor: m.id,
            rotulo: m.nome,
            detalhe: tOu(`model.${m.id}`, ""),
          })),
          rascunho.modelo,
        )}
        ${comboHtml(
          "formato",
          t("create.format"),
          ["9:16", "16:9", "1:1"].map((f) => ({ valor: f, rotulo: f })),
          rascunho.formato,
        )}
        ${comboHtml(
          "duracao",
          t("create.duration"),
          ["5", "10"].map((n) => ({
            valor: n,
            rotulo: t("create.seconds", { n }),
          })),
          rascunho.duracao,
        )}
        ${comboHtml(
          "movimento",
          t("create.camera"),
          MOVIMENTOS.map((m) => ({ valor: m, rotulo: t(`move.${m}`) })),
          rascunho.movimento,
        )}
      </div>
      <p class="erro-campo" id="erro-criar" role="alert"></p>
      <div class="enviar"><span class="mono" id="custo"></span>
        <button class="btn btn-accent btn-grande" type="submit">${t("create.submit")}</button></div>
    </section>
  </form>`;

  const prompt = $<HTMLTextAreaElement>("#prompt");
  const custo = () => {
    const m = modelos.find((x) => x.id === rascunho.modelo);
    $("#custo").textContent = t("create.cost", {
      custo: (rascunho.duracao === "10" ? m?.custo10 : m?.custo5) ?? 0,
      saldo: estado.usuario?.creditos ?? 0,
      limite: estado.cfg?.limiteDiario ?? 0,
    });
  };
  estado.aoAtualizar = () => {
    atualizarShell();
    custo();
  };
  custo();
  ligarCombos(main, (id, valor) => {
    rascunho[id as keyof DadosJob] = valor;
    custo();
  });
  prompt.addEventListener("input", () => (rascunho.prompt = prompt.value));
  aoClicar(main, "[data-preset]", (b) => {
    prompt.value = rascunho.prompt = b.dataset.preset ?? "";
  });
  ligarDrop("foto");
  ligarDrop("video");
  $("#form-criar").addEventListener("submit", (e) => {
    e.preventDefault();
    void enviar();
  });
}

async function enviar() {
  const erro = $("#erro-criar");
  const dados = { ...rascunho, prompt: rascunho.prompt.trim() };
  if (!foto) return void (erro.textContent = erroTexto("photo_required"));
  if (dados.prompt.length < 3)
    return void (erro.textContent = erroTexto("prompt_length"));
  const btn = $<HTMLButtonElement>('#form-criar button[type="submit"]');
  btn.disabled = true;
  btn.textContent = t("create.sending");
  try {
    if (navigator.onLine) {
      await enviarJob(dados, foto, video, videoDuracao);
      toast(t("toast.queued"));
    } else {
      await guardarOffline(dados, foto, video, videoDuracao);
      toast(t("toast.offline"));
    }
    rascunho = { ...PADRAO };
    foto = video = null;
    location.hash = "#/fila";
  } catch (err) {
    erro.textContent = (err as Error).message;
    btn.disabled = false;
    btn.textContent = t("create.submit");
  }
}

function duracaoDoVideo(url: string) {
  return new Promise<number>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => resolve(v.duration || 0);
    v.onerror = () => resolve(0);
    v.src = url;
  });
}

function previa(tipo: "foto" | "video", file: File) {
  const url = URL.createObjectURL(file);
  const midia =
    tipo === "foto"
      ? `<img src="${url}" alt="${esc(file.name)}" />`
      : `<video src="${url}" muted loop playsinline ${matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : "autoplay"}></video>`;
  $(`#drop-${tipo}`).innerHTML =
    `${midia}<span class="trocar">${t("create.replace")}</span>`;
}

function ligarDrop(tipo: "foto" | "video") {
  const alvo = $<HTMLButtonElement>(`#drop-${tipo}`);
  const input = $<HTMLInputElement>(`#input-${tipo}`);
  const escolher = async (file?: File) => {
    if (!file) return;
    if (tipo === "video") {
      const duracao = await duracaoDoVideo(URL.createObjectURL(file));
      if (duracao > 15.5) return toast(erroTexto("video_too_long"), true);
      video = file;
      videoDuracao = duracao;
    } else foto = file;
    previa(tipo, file);
    $("#erro-criar").textContent = "";
  };
  const atual = tipo === "foto" ? foto : video;
  if (atual) previa(tipo, atual);
  alvo.addEventListener("click", () => input.click());
  alvo.addEventListener("dragover", (e) => {
    e.preventDefault();
    alvo.classList.add("arrastando");
  });
  alvo.addEventListener("dragleave", () => alvo.classList.remove("arrastando"));
  alvo.addEventListener("drop", (e) => {
    e.preventDefault();
    alvo.classList.remove("arrastando");
    void escolher(e.dataTransfer?.files?.[0]);
  });
  input.addEventListener("change", () => void escolher(input.files?.[0]));
}
