import { t } from "../i18n";
import { api, dataHora, postar } from "../state";
import {
  $,
  abrirModal,
  aoClicar,
  esc,
  icone,
  marca,
  seletorIdioma,
  toast,
} from "../ui";

interface Link {
  codigo: string;
  emissor: string;
  expiraEm: string;
}

const ficha = (l: Link) =>
  `<dl class="ficha"><div><dt>${t("share.issuer")}</dt><dd>${esc(l.emissor)}</dd></div>
   <div><dt>${t("share.code")}</dt><dd class="mono codigo">${esc(l.codigo)}</dd></div>
   <div><dt>${t("share.until")}</dt><dd class="mono">${dataHora(l.expiraEm)}</dd></div></dl>`;

export async function compartilhar(jobId: string) {
  let link: Link & { token: string };
  try {
    link = await postar(`/api/jobs/${jobId}/share`);
  } catch (err) {
    return toast((err as Error).message, true);
  }
  const url = `${location.origin}/#/s/${link.token}`;
  const d = abrirModal(
    t("share.title"),
    `${ficha(link)}
     <div class="campo"><label for="link">${t("share.link")}</label><input id="link" type="text" readonly value="${esc(url)}" /></div>
     <div class="acoes"><button type="button" class="btn btn-accent" data-copiar>${t("share.copy")}</button>
     ${"share" in navigator ? `<button type="button" class="btn" data-enviar>${t("share.send")}</button>` : ""}</div>`,
  );
  aoClicar(d, "[data-copiar]", async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast(t("toast.copied"));
    } catch {
      $<HTMLInputElement>("#link", d).select();
      toast(t("toast.copyfail"), true);
    }
  });
  aoClicar(d, "[data-enviar]", () => {
    void navigator.share({ title: "Kadra", url }).catch(() => undefined);
  });
}

/** Página pública: emissor, código e validade antes de mostrar o vídeo. */
export async function telaPublica(token: string) {
  const base = `/api/publico/share/${encodeURIComponent(token)}`;
  const pagina = (corpo: string) => {
    $("#app").innerHTML =
      `<main class="publico"><header>${marca()}${seletorIdioma()}</header>${corpo}</main>`;
  };
  pagina("");
  let link: Link;
  try {
    link = await api<Link>(base);
  } catch {
    return pagina(
      `<div class="vazio-estado"><strong>${t("public.expired")}</strong><span>${t("public.expired.p")}</span></div>`,
    );
  }
  pagina(`<h1>${t("public.title")}</h1><p class="apoio">${t("public.check")}</p>${ficha(link)}
    <button type="button" class="btn btn-accent btn-grande" data-confirmar>${t("public.confirm")}</button>`);
  aoClicar($("#app"), "[data-confirmar]", async () => {
    try {
      const cena = await postar<{ prompt: string }>(`${base}/confirmar`);
      pagina(`<h1>${esc(cena.prompt)}</h1>${ficha(link)}
        <video src="${base}/video" controls autoplay loop playsinline></video>
        <a class="btn btn-accent" href="${base}/video?baixar=1" download>${icone("download")}${t("lib.download")}</a>`);
    } catch {
      void telaPublica(token);
    }
  });
}
