import "@fontsource-variable/gabarito";
import "@fontsource/martian-mono/400.css";
import "@fontsource/martian-mono/700.css";
import "./styles/base.css";
import "./styles/landing.css";
import "./styles/shell.css";
import "./styles/studio.css";
import "./styles/library.css";
import "./styles/responsive.css";
import { definirIdioma, t, type Idioma } from "./i18n";
import { sincronizarOffline } from "./offline";
import {
  api,
  carregarJobs,
  estado,
  substituirJob,
  type Config,
  type Job,
  type Usuario,
} from "./state";
import { fecharModal, toast } from "./ui";
import { telaEntrar } from "./views/auth";
import { telaCreditos } from "./views/billing";
import { telaCriar } from "./views/create";
import { convite, pararLanding, telaInicio } from "./views/landing";
import { telaBiblioteca } from "./views/library";
import { telaEsqueci, telaRedefinir } from "./views/password";
import { telaFila } from "./views/queue";
import { telaPublica } from "./views/share";

const ESTUDIO: Record<string, () => unknown> = {
  criar: telaCriar,
  fila: telaFila,
  biblioteca: telaBiblioteca,
  creditos: telaCreditos,
};

let sse: EventSource | null = null;

function conectar() {
  if (sse || !estado.usuario) return;
  sse = new EventSource("/api/jobs/stream");
  sse.onmessage = async (e) => {
    const dados = JSON.parse(e.data) as { tipo: string; job?: Job };
    if (!dados.job) return;
    const antes = estado.jobs.find((j) => j.id === dados.job?.id)?.status;
    substituirJob(dados.job);
    if (antes !== dados.job.status) {
      if (dados.job.status === "pronto") toast(t("toast.ready"));
      // Estorno e saldo vêm do servidor.
      if (["pronto", "erro"].includes(dados.job.status))
        await carregarJobs().catch(() => undefined);
    }
    estado.aoAtualizar();
  };
  sse.onerror = () => {
    desconectar();
    setTimeout(conectar, 5000);
  };
}

function desconectar() {
  sse?.close();
  sse = null;
}

async function aoEntrar() {
  await carregarJobs();
  conectar();
  location.hash = "#/criar";
}

function renderizar() {
  const [caminho, consulta] = location.hash.replace(/^#\//, "").split("?");
  const [pagina, parametro] = caminho.split("/");
  fecharModal();
  pararLanding();
  estado.aoAtualizar = () => {};
  if (!estado.usuario) desconectar();
  window.scrollTo(0, 0);
  if (pagina === "s" && parametro) return void telaPublica(parametro);
  if (pagina === "entrar" || pagina === "cadastro")
    return telaEntrar(pagina === "cadastro", aoEntrar);
  if (pagina === "esqueci") return telaEsqueci();
  if (pagina === "reset")
    return telaRedefinir(new URLSearchParams(consulta).get("token") ?? "");
  if (ESTUDIO[pagina]) {
    if (!estado.usuario) return telaEntrar(false, aoEntrar);
    return void ESTUDIO[pagina]();
  }
  telaInicio();
}

async function sincronizar() {
  if (await sincronizarOffline()) {
    toast(t("toast.synced"));
    estado.aoAtualizar();
  }
}

document.addEventListener("click", (e) => {
  const botao = (e.target as Element).closest<HTMLElement>("[data-lang]");
  if (!botao) return;
  definirIdioma(botao.dataset.lang as Idioma);
  const y = window.scrollY;
  renderizar();
  window.scrollTo(0, y);
});
window.addEventListener("hashchange", renderizar);
window.addEventListener("online", () => {
  renderizar();
  void sincronizar();
});
window.addEventListener("offline", renderizar);
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  convite.evento = e as Event & { prompt: () => Promise<void> };
  if (!location.hash.startsWith("#/") || location.hash === "#/") telaInicio();
});

async function iniciar() {
  estado.cfg = await api<Config>("/api/config").catch(() => null);
  const eu = await api<{ usuario: Usuario }>("/api/auth/eu").catch(() => null);
  if (eu) {
    estado.usuario = eu.usuario;
    await carregarJobs().catch(() => undefined);
    conectar();
  }
  renderizar();
  void sincronizar();
  navigator.serviceWorker?.register("/sw.js").catch(() => undefined);
}

void iniciar();
