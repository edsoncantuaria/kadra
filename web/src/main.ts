import "@fontsource-variable/gabarito";
import "@fontsource/martian-mono/400.css";
import "@fontsource/martian-mono/700.css";
import "./styles.css";
import { createMorph } from "morphicons/dom";

interface Usuario {
  id: string;
  nome: string;
  email: string;
  creditos: number;
}
interface ModeloCfg {
  id: string;
  nome: string;
  descricao: string;
  custo5: number;
  custo10: number;
}
interface Plano {
  id: string;
  nome: string;
  creditos: number;
  precoCentavos: number;
  periodo: string;
  destaque: boolean;
}
interface Config {
  modoTeste: boolean;
  retencaoDias: number;
  limiteDiario: number;
  modelos: ModeloCfg[];
  planos: Plano[];
}
interface Job {
  id: string;
  prompt: string;
  modelo: string;
  formato: string;
  duracao: number;
  movimento: string;
  status: string;
  progresso: number;
  provedor: string;
  custo: number;
  erro: string | null;
  temFoto: boolean;
  temMovimento: boolean;
  temResultado: boolean;
  shareToken: string | null;
  criadoEm: string;
  expiraEm: string;
}
interface Pedido {
  id: string;
  plano: string;
  planoNome: string;
  creditos: number;
  totalCentavos: number;
  pagoCentavos: number;
  restanteCentavos: number;
  metodo: string;
  parcelas: number;
  status: string;
  recibo: string;
  venceEm: string | null;
  criadoEm: string;
}

const app = document.getElementById("app") as HTMLElement;
let cfg: Config | null = null;
let usuario: Usuario | null = null;
let jobs: Job[] = [];
let rota = "inicio";
let sse: EventSource | null = null;
let instalarEvento: Event | null = null;

const STATUS_ROTULO: Record<string, string> = {
  na_fila: "Na fila",
  processando: "Processando",
  pronto: "Pronto",
  erro: "Erro",
  cancelado: "Cancelado",
  expirado: "Expirado",
};
const MOVIMENTO_ROTULO: Record<string, string> = {
  aproximar: "Aproximar",
  afastar: "Afastar",
  panoramica: "Panorâmica",
  orbitar: "Orbitar",
  fixo: "Câmera fixa",
};

function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );
}
function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
function dataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}
function diasRestantes(iso: string): number {
  return Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000),
  );
}
function modeloNome(id: string): string {
  return cfg?.modelos.find((m) => m.id === id)?.nome ?? id;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers:
      init?.body instanceof FormData
        ? undefined
        : { "Content-Type": "application/json" },
    ...init,
  });
  const json = (await res.json().catch(() => ({}))) as T & { erro?: string };
  if (!res.ok) throw new Error(json.erro ?? `Erro ${res.status}.`);
  return json;
}

function toast(mensagem: string, erro = false) {
  const root = document.getElementById("toasts") as HTMLElement;
  const el = document.createElement("div");
  el.className = `toast${erro ? " erro" : ""}`;
  el.textContent = mensagem;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function fecharModal() {
  (document.getElementById("modal-root") as HTMLElement).innerHTML = "";
}
function abrirModal(html: string, largo = false): HTMLElement {
  const root = document.getElementById("modal-root") as HTMLElement;
  root.innerHTML = `<div class="modal-fundo"><div class="modal${largo ? " largo" : ""}" role="dialog" aria-modal="true">
    <button class="fechar" aria-label="Fechar">✕</button>${html}</div></div>`;
  const fundo = root.querySelector(".modal-fundo") as HTMLElement;
  fundo.addEventListener("click", (e) => {
    if (e.target === fundo) fecharModal();
  });
  (root.querySelector(".fechar") as HTMLElement).addEventListener(
    "click",
    fecharModal,
  );
  const foco = root.querySelector<HTMLElement>(
    "input, textarea, button:not(.fechar)",
  );
  foco?.focus();
  return root.querySelector(".modal") as HTMLElement;
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") fecharModal();
});

interface OpcaoCombo {
  valor: string;
  rotulo: string;
  detalhe?: string;
}
/* Chevron de estado (fechado/aberto) com morph de mola na cor do sistema. */
const CHEVRON_FECHADO = "M6 9l6 6 6-6";
const CHEVRON_ABERTO = "M6 15l6-6 6 6";
const morphsCombo = new WeakMap<HTMLElement, ReturnType<typeof createMorph>>();

function comboHtml(id: string, opcoes: OpcaoCombo[], valor: string): string {
  const atual = opcoes.find((o) => o.valor === valor) ?? opcoes[0];
  return `<div class="combo" data-combo="${id}" data-valor="${esc(atual.valor)}">
    <button type="button" aria-haspopup="listbox" aria-expanded="false"><span data-combo-rotulo>${esc(atual.rotulo)}</span><span class="combo-seta" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${CHEVRON_FECHADO}"/></svg></span></button>
    <div class="combo-lista" role="listbox" hidden>
      ${opcoes
        .map(
          (
            o,
          ) => `<button type="button" role="option" data-valor="${esc(o.valor)}" class="${o.valor === atual.valor ? "marcado" : ""}">
        <span>${esc(o.rotulo)}${o.detalhe ? `<small>${esc(o.detalhe)}</small>` : ""}</span>
        ${o.valor === atual.valor ? "<span aria-hidden='true'>●</span>" : ""}
      </button>`,
        )
        .join("")}
    </div></div>`;
}
function ligarCombos(
  raiz: ParentNode,
  aoMudar?: (id: string, valor: string) => void,
) {
  raiz.querySelectorAll<HTMLElement>("[data-combo]").forEach((combo) => {
    const botao = combo.querySelector(":scope > button") as HTMLButtonElement;
    const lista = combo.querySelector(".combo-lista") as HTMLElement;
    const morph = createMorph(
      botao.querySelector("path") as SVGPathElement,
      CHEVRON_FECHADO,
      { reducedMotion: "user", strokeWidth: 2.6 },
    );
    morphsCombo.set(combo, morph);
    botao.addEventListener("click", () => {
      const abrir = lista.hidden;
      document.querySelectorAll<HTMLElement>(".combo").forEach((outro) => {
        if (outro === combo) return;
        (outro.querySelector(".combo-lista") as HTMLElement).hidden = true;
        outro.classList.remove("aberto");
        outro
          .querySelector(":scope > button")
          ?.setAttribute("aria-expanded", "false");
        morphsCombo.get(outro)?.morphTo(CHEVRON_FECHADO);
      });
      lista.hidden = !abrir;
      combo.classList.toggle("aberto", abrir);
      botao.setAttribute("aria-expanded", String(abrir));
      morph.morphTo(abrir ? CHEVRON_ABERTO : CHEVRON_FECHADO);
    });
    lista
      .querySelectorAll<HTMLButtonElement>("button[data-valor]")
      .forEach((op) => {
        op.addEventListener("click", () => {
          combo.dataset.valor = op.dataset.valor;
          const rotulo = botao.querySelector("[data-combo-rotulo]");
          if (rotulo)
            rotulo.textContent =
              op.querySelector("span")?.childNodes[0]?.textContent ??
              op.textContent;
          lista.hidden = true;
          combo.classList.remove("aberto");
          botao.setAttribute("aria-expanded", "false");
          morph.morphTo(CHEVRON_FECHADO);
          lista
            .querySelectorAll("button")
            .forEach((b) => b.classList.toggle("marcado", b === op));
          aoMudar?.(combo.dataset.combo as string, op.dataset.valor as string);
        });
      });
  });
}
document.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".combo")) {
    document
      .querySelectorAll<HTMLElement>(".combo-lista")
      .forEach((l) => (l.hidden = true));
    document.querySelectorAll<HTMLElement>(".combo.aberto").forEach((c) => {
      c.classList.remove("aberto");
      c.querySelector(":scope > button")?.setAttribute(
        "aria-expanded",
        "false",
      );
      morphsCombo.get(c)?.morphTo(CHEVRON_FECHADO);
    });
  }
});
function valorCombo(id: string): string {
  return (
    document.querySelector<HTMLElement>(`[data-combo="${id}"]`)?.dataset
      .valor ?? ""
  );
}

function infoHtml(texto: string): string {
  return `<span class="rel"><button type="button" class="info-btn" aria-label="Mais informações" data-info="${esc(texto)}">i</button></span>`;
}
function ligarInfos(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLButtonElement>("[data-info]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      document.querySelectorAll(".popover").forEach((p) => p.remove());
      const pop = document.createElement("div");
      pop.className = "popover";
      pop.textContent = btn.dataset.info ?? "";
      pop.style.top = "30px";
      pop.style.left = "0";
      btn.parentElement?.appendChild(pop);
      setTimeout(() => {
        document.addEventListener("click", () => pop.remove(), { once: true });
      }, 0);
    });
  });
}

function marcaHtml(): string {
  return `<a class="marca" href="#/" aria-label="Kadra, início"><span class="quadro"></span>KADRA<span class="ponto" aria-hidden="true"></span></a>`;
}
function timecodeAgora(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(Math.floor(d.getMilliseconds() / 40))}`;
}

/* ---------------- landing ---------------- */
function telaInicio() {
  rota = "inicio";
  const frames = [
    ["cena-1", "RETRATO", "00:00:04:12", true],
    ["cena-2", "PRODUTO", "00:00:09:03", false],
    ["cena-3", "CIDADE", "00:00:14:20", false],
    ["cena-4", "SHOW", "00:00:21:07", true],
    ["cena-5", "MAR", "00:00:27:16", false],
    ["cena-6", "COMIDA", "00:00:33:01", false],
  ] as const;
  const tira = [...frames, ...frames]
    .map(
      ([cena, rotulo, tc, circulo]) => `
    <div class="frame"><div class="cena ${cena}"></div>
      ${circulo ? '<div class="circulo"></div>' : ""}
      <span class="tc">${tc}</span><span class="rotulo">${rotulo}</span></div>`,
    )
    .join("");
  app.innerHTML = `
    <header class="topo">${marcaHtml()}
      <span class="timecode" data-timecode>${timecodeAgora()}</span>
      <nav>
        <a class="btn btn-fantasma btn-pequeno" href="#/creditos">Planos</a>
        ${
          usuario
            ? `<a class="btn btn-escuro btn-pequeno" href="#/criar">Abrir o app</a>`
            : `<a class="btn btn-fantasma btn-pequeno" href="#/entrar">Entrar</a>
             <a class="btn btn-acao btn-pequeno" href="#/criar">Criar vídeo</a>`
        }
      </nav></header>
    <main>
      <section class="hero">
        <h1>Foto parada. <span class="risco">Cena</span> em movimento.</h1>
        <p>Foto e vídeo curto entram na fila e voltam como cena 9:16 pronta para baixar. Status ao vivo, sem esperar na tela.</p>
        <div class="hero-acoes">
          <a class="btn btn-acao" href="#/criar">Criar vídeo</a>
          ${cfg?.modoTeste ? `<span class="selo-teste"><span class="ponto"></span>Modo teste: simulador local, sem custo</span>` : ""}
          ${instalarEvento ? `<button class="btn" id="instalar">Instalar app</button>` : ""}
        </div>
      </section>
      <div class="tira-wrap" aria-hidden="true"><div class="tira"><div class="tira-trilho">${tira}</div></div></div>
      <section class="secao">
        <h2>Da foto ao arquivo, em três quadros.</h2>
        <div class="passos">
          <article class="passo"><span class="num">QUADRO 01</span><h3>Enviar</h3>
            <p>Foto obrigatória, vídeo de movimento opcional até 15s e uma frase descrevendo a cena.</p></article>
          <article class="passo"><span class="num">QUADRO 02</span><h3>Acompanhar a fila</h3>
            <p>Na fila, processando, pronto. O status chega ao vivo, mesmo com o app fechado no bolso.</p></article>
          <article class="passo"><span class="num">QUADRO 03</span><h3>Baixar e compartilhar</h3>
            <p>Player 9:16, download e link de compartilhamento. Arquivos somem sozinhos em ${cfg?.retencaoDias ?? 7} dias.</p></article>
        </div>
      </section>
      <section class="secao" style="padding-top:0">
        <h2>Créditos sem letra miúda.</h2>
        <p class="apoio">Geração de 5s custa a partir de 4 créditos. Erro ou cancelamento devolve o saldo na hora. Valores de demonstração.</p>
        <div class="planos-grade">${(cfg?.planos ?? []).map((p) => planoHtml(p)).join("")}</div>
      </section>
    </main>
    <footer class="rodape">${marcaHtml()}
      <span>Arquivos excluídos automaticamente após ${cfg?.retencaoDias ?? 7} dias.</span>
      <span class="timecode">REC ● ${timecodeAgora()}</span></footer>`;
  ligarPlanos(app);
  const btnInstalar = document.getElementById("instalar");
  btnInstalar?.addEventListener("click", async () => {
    const ev = instalarEvento as unknown as {
      prompt: () => Promise<void>;
    } | null;
    await ev?.prompt();
    instalarEvento = null;
    telaInicio();
  });
  iniciarTimecode();
}

function planoHtml(p: Plano): string {
  return `<article class="plano${p.destaque ? " destaque" : ""}">
    <span class="nome">${esc(p.nome)}</span>
    <span class="preco">${reais(p.precoCentavos)}</span>
    <span class="detalhe">${p.creditos} créditos · ${esc(p.periodo)} · demo</span>
    <button class="btn ${p.destaque ? "btn-acao" : ""}" data-plano="${p.id}">Comprar créditos</button>
  </article>`;
}
function ligarPlanos(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLButtonElement>("[data-plano]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!usuario) {
        location.hash = "#/entrar";
        return;
      }
      abrirCheckout(btn.dataset.plano as string);
    });
  });
}

let timerTc: number | undefined;
function iniciarTimecode() {
  window.clearInterval(timerTc);
  timerTc = window.setInterval(() => {
    document
      .querySelectorAll("[data-timecode]")
      .forEach((el) => (el.textContent = timecodeAgora()));
  }, 250);
}

/* ---------------- auth ---------------- */
function telaEntrar(cadastro = false) {
  rota = "entrar";
  app.innerHTML = `<main class="auth-wrap"><section class="cartao auth-cartao">
    ${marcaHtml()}
    <h1>${cadastro ? "Criar conta" : "Entrar"}</h1>
    <p class="apoio" style="color:var(--tinta-2)">${cadastro ? "8 créditos de boas-vindas, sem cartão." : "Conta demo: demo@kadra.app · kadra1234"}</p>
    <form id="form-auth" style="margin-top:22px">
      ${cadastro ? `<div class="campo"><label for="nome">Nome</label><input id="nome" type="text" autocomplete="name" required /></div>` : ""}
      <div class="campo"><label for="email">E-mail</label>
        <input id="email" type="email" autocomplete="email" required value="${cadastro ? "" : "demo@kadra.app"}" /></div>
      <div class="campo"><label for="senha">Senha</label>
        <input id="senha" type="password" autocomplete="${cadastro ? "new-password" : "current-password"}" required minlength="8" value="${cadastro ? "" : "kadra1234"}" /></div>
      <p class="erro-campo" id="erro-auth" role="alert"></p>
      <button class="btn btn-acao" style="width:100%" type="submit">${cadastro ? "Criar conta e ganhar 8 créditos" : "Entrar"}</button>
    </form>
    <p style="text-align:center;margin:18px 0 0">
      ${
        cadastro
          ? `Já tem conta? <a href="#/entrar"><strong>Entrar</strong></a>`
          : `Sem conta? <a href="#/cadastro"><strong>Criar conta</strong></a>`
      }
    </p></section></main>`;
  document
    .getElementById("form-auth")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (document.getElementById("email") as HTMLInputElement)
        .value;
      const senha = (document.getElementById("senha") as HTMLInputElement)
        .value;
      try {
        const r = cadastro
          ? await api<{ usuario: Usuario }>("/api/auth/cadastro", {
              method: "POST",
              body: JSON.stringify({
                nome: (document.getElementById("nome") as HTMLInputElement)
                  .value,
                email,
                senha,
              }),
            })
          : await api<{ usuario: Usuario }>("/api/auth/entrar", {
              method: "POST",
              body: JSON.stringify({ email, senha }),
            });
        usuario = r.usuario;
        await carregarJobs();
        conectarSse();
        location.hash = "#/criar";
        toast(
          `Olá, ${usuario.nome.split(" ")[0]}. Saldo: ${usuario.creditos} créditos.`,
        );
      } catch (err) {
        (document.getElementById("erro-auth") as HTMLElement).textContent = (
          err as Error
        ).message;
      }
    });
}

/* ---------------- shell do app ---------------- */
const NAV = [
  ["criar", "Criar", "＋"],
  ["fila", "Fila", "▦"],
  ["biblioteca", "Biblioteca", "▤"],
  ["creditos", "Créditos", "◉"],
] as const;

function ativos(): number {
  return jobs.filter((j) => ["na_fila", "processando"].includes(j.status))
    .length;
}

function shell(conteudo: string): string {
  const n = ativos();
  return `<div class="app-shell">
    <aside class="rail">${marcaHtml()}
      <nav>${NAV.map(
        ([id, rotulo]) => `
        <button data-nav="${id}" class="${rota === id ? "ativo" : ""}">${rotulo}
          ${id === "fila" && n > 0 ? `<span class="badge">${n}</span>` : ""}</button>`,
      ).join("")}
      </nav>
      <div class="saldo"><div class="valor">${usuario?.creditos ?? 0}</div>
        <div class="rotulo">créditos disponíveis</div>
        <div class="usuario" style="margin-top:14px">${esc(usuario?.nome ?? "")}<br>${esc(usuario?.email ?? "")}</div>
        <button class="btn btn-fantasma btn-pequeno" id="sair" style="color:#c6cad3;margin-top:10px;padding-left:0">Sair</button>
      </div></aside>
    <main class="conteudo">${conteudo}</main>
    <nav class="barra-inferior">${NAV.map(
      ([id, rotulo, icone]) => `
      <button data-nav="${id}" class="${rota === id ? "ativo" : ""}">
        <span aria-hidden="true" style="font-size:19px">${icone}</span>${rotulo}
        ${id === "fila" && n > 0 ? `<span class="badge">${n}</span>` : ""}</button>`,
    ).join("")}
    </nav></div>`;
}

function ligarShell() {
  document.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      location.hash = `#/${btn.dataset.nav}`;
    });
  });
  document.getElementById("sair")?.addEventListener("click", async () => {
    await api("/api/auth/sair", { method: "POST", body: "{}" }).catch(
      () => undefined,
    );
    usuario = null;
    jobs = [];
    sse?.close();
    sse = null;
    location.hash = "#/";
  });
}

function cabecalho(titulo: string, apoio: string, extra = ""): string {
  return `<div class="cabecalho"><div><h1>${titulo}</h1><p class="apoio">${apoio}</p></div>${extra}</div>
    ${cfg?.modoTeste ? `<p style="margin:-12px 0 22px"><span class="selo-teste"><span class="ponto"></span>Modo teste ativo: simulador local monta o vídeo, nenhum provedor pago é chamado</span></p>` : ""}
    ${navigator.onLine ? "" : `<p class="banner-offline" style="border-radius:10px;margin-bottom:20px">Sem conexão. A biblioteca em cache continua visível e criações ficam guardadas no aparelho.</p>`}`;
}

/* ---------------- criar ---------------- */
let fotoArquivo: File | null = null;
let videoArquivo: File | null = null;
let videoDuracao = 0;

function telaCriar() {
  rota = "criar";
  fotoArquivo = null;
  videoArquivo = null;
  videoDuracao = 0;
  const modelos = cfg?.modelos ?? [];
  app.innerHTML = shell(`
    ${cabecalho("Criar vídeo", "Foto, uma frase e o movimento de câmera. O resto acontece na fila.")}
    <form id="form-criar" class="cartao">
      <div class="grade-2">
        <div class="campo"><label>Foto ${infoHtml("JPG, PNG ou WebP até 10 MB. É o primeiro quadro da cena.")}</label>
          <button type="button" class="drop" id="drop-foto">
            <span class="vazio"><strong>Enviar foto</strong><span>Toque ou arraste · até 10 MB</span></span>
          </button>
          <input type="file" id="input-foto" accept="image/jpeg,image/png,image/webp" hidden /></div>
        <div class="campo"><label>Vídeo de movimento <span class="dica">(opcional)</span> ${infoHtml("Vídeo curto até 15s e 30 MB usado como referência de movimento, quando o modelo aceita.")}</label>
          <button type="button" class="drop" id="drop-video">
            <span class="vazio"><strong>Enviar vídeo curto</strong><span>MP4, WebM ou MOV · até 15s</span></span>
          </button>
          <input type="file" id="input-video" accept="video/mp4,video/webm,video/quicktime" hidden /></div>
      </div>
      <div class="campo"><label for="prompt">Cena</label>
        <textarea id="prompt" maxlength="500" placeholder="Ex.: retrato ganha respiro, luz da janela varre o rosto"></textarea>
        <div class="chips">
          ${["Produto gira sobre fundo limpo, sombra macia", "Rua ao entardecer, câmera desliza entre letreiros", "Maré sobe na areia, espuma desenha a borda"].map((s) => `<button type="button" class="chip" data-sugestao="${esc(s)}">${esc(s)}</button>`).join("")}
        </div></div>
      <div class="grade-4">
        <div class="campo"><label>Modelo</label>${comboHtml(
          "modelo",
          modelos.map((m) => ({
            valor: m.id,
            rotulo: m.nome,
            detalhe: m.descricao,
          })),
          modelos[0]?.id ?? "",
        )}</div>
        <div class="campo"><label>Formato</label>${comboHtml(
          "formato",
          [
            { valor: "9:16", rotulo: "9:16 vertical" },
            { valor: "16:9", rotulo: "16:9 horizontal" },
            { valor: "1:1", rotulo: "1:1 quadrado" },
          ],
          "9:16",
        )}</div>
        <div class="campo"><label>Duração</label>${comboHtml(
          "duracao",
          [
            { valor: "5", rotulo: "5 segundos" },
            { valor: "10", rotulo: "10 segundos" },
          ],
          "5",
        )}</div>
        <div class="campo"><label>Câmera</label>${comboHtml(
          "movimento",
          Object.entries(MOVIMENTO_ROTULO).map(([valor, rotulo]) => ({
            valor,
            rotulo,
          })),
          "aproximar",
        )}</div>
      </div>
      <p class="erro-campo" id="erro-criar" role="alert"></p>
      <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
        <span class="dica" id="custo-criar" style="color:var(--tinta-2);font-weight:650"></span>
        <button class="btn btn-acao" type="submit" id="enviar-fila">Enviar para a fila</button>
      </div>
    </form>`);
  ligarShell();
  ligarInfos(app);

  const atualizarCusto = () => {
    const modelo = modelos.find((m) => m.id === valorCombo("modelo"));
    const custo =
      valorCombo("duracao") === "10" ? modelo?.custo10 : modelo?.custo5;
    (document.getElementById("custo-criar") as HTMLElement).textContent =
      `Custa ${custo ?? 0} créditos · saldo ${usuario?.creditos ?? 0} · limite ${cfg?.limiteDiario ?? 20}/dia`;
  };
  ligarCombos(app, atualizarCusto);
  atualizarCusto();

  document
    .querySelectorAll<HTMLButtonElement>("[data-sugestao]")
    .forEach((chip) => {
      chip.addEventListener("click", () => {
        (document.getElementById("prompt") as HTMLTextAreaElement).value =
          chip.dataset.sugestao ?? "";
      });
    });

  ligarDrop("foto", (file) => {
    fotoArquivo = file;
  });
  ligarDrop("video", (file, duracao) => {
    videoArquivo = file;
    videoDuracao = duracao ?? 0;
  });

  document
    .getElementById("form-criar")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const erro = document.getElementById("erro-criar") as HTMLElement;
      const prompt = (
        document.getElementById("prompt") as HTMLTextAreaElement
      ).value.trim();
      if (!fotoArquivo) {
        erro.textContent = "Envie a foto primeiro.";
        return;
      }
      if (prompt.length < 3) {
        erro.textContent = "Descreva a cena em uma frase.";
        return;
      }
      const dados = {
        prompt,
        modelo: valorCombo("modelo"),
        formato: valorCombo("formato"),
        duracao: valorCombo("duracao"),
        movimento: valorCombo("movimento"),
      };
      if (!navigator.onLine) {
        await guardarOffline(dados, fotoArquivo, videoArquivo, videoDuracao);
        toast(
          "Sem conexão: criação guardada no aparelho e enviada ao reconectar.",
        );
        location.hash = "#/fila";
        return;
      }
      const btn = document.getElementById("enviar-fila") as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = "Enviando…";
      try {
        await enviarJob(dados, fotoArquivo, videoArquivo, videoDuracao);
        toast("Na fila. O status chega ao vivo.");
        location.hash = "#/fila";
      } catch (err) {
        erro.textContent = (err as Error).message;
        btn.disabled = false;
        btn.textContent = "Enviar para a fila";
      }
    });
}

function ligarDrop(
  tipo: "foto" | "video",
  aoEscolher: (f: File, duracao?: number) => void,
) {
  const drop = document.getElementById(`drop-${tipo}`) as HTMLButtonElement;
  const input = document.getElementById(`input-${tipo}`) as HTMLInputElement;
  drop.addEventListener("click", () => input.click());
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("arrastando");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("arrastando"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("arrastando");
    const file = e.dataTransfer?.files?.[0];
    if (file) void mostrar(file);
  });
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void mostrar(file);
  });
  async function mostrar(file: File) {
    const url = URL.createObjectURL(file);
    if (tipo === "foto") {
      drop.innerHTML = `<img src="${url}" alt="Foto escolhida" /><span class="trocar">Trocar foto</span>`;
      aoEscolher(file);
    } else {
      const duracao = await new Promise<number>((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.src = url;
        v.onloadedmetadata = () => resolve(v.duration || 0);
        v.onerror = () => resolve(0);
      });
      if (duracao > 15.5) {
        toast("Vídeo de referência até 15 segundos.", true);
        return;
      }
      drop.innerHTML = `<video src="${url}" muted loop autoplay playsinline></video><span class="trocar">Trocar vídeo · ${duracao.toFixed(0)}s</span>`;
      aoEscolher(file, duracao);
    }
  }
}

interface DadosJob {
  prompt: string;
  modelo: string;
  formato: string;
  duracao: string;
  movimento: string;
}
async function enviarJob(
  dados: DadosJob,
  foto: File,
  video: File | null,
  duracaoVideo: number,
) {
  const form = new FormData();
  form.set("prompt", dados.prompt);
  form.set("modelo", dados.modelo);
  form.set("formato", dados.formato);
  form.set("duracao", dados.duracao);
  form.set("movimento", dados.movimento);
  form.set("foto", foto);
  if (video) {
    form.set("movimentoVideo", video);
    form.set("movimentoDuracao", String(duracaoVideo));
  }
  const r = await api<{ job: Job }>("/api/jobs", {
    method: "POST",
    body: form,
  });
  jobs = [r.job, ...jobs];
  if (usuario) usuario.creditos -= r.job.custo;
  return r.job;
}

/* fila offline no aparelho */
function arquivoParaDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("leitura"));
    leitor.readAsDataURL(file);
  });
}
async function guardarOffline(
  dados: DadosJob,
  foto: File,
  video: File | null,
  duracaoVideo: number,
) {
  const fila = JSON.parse(
    localStorage.getItem("kadra-offline") ?? "[]",
  ) as unknown[];
  fila.push({
    dados,
    duracaoVideo,
    foto: {
      nome: foto.name,
      tipo: foto.type,
      dados: await arquivoParaDataUrl(foto),
    },
    video: video
      ? {
          nome: video.name,
          tipo: video.type,
          dados: await arquivoParaDataUrl(video),
        }
      : null,
  });
  localStorage.setItem("kadra-offline", JSON.stringify(fila));
}
async function sincronizarOffline() {
  const fila = JSON.parse(
    localStorage.getItem("kadra-offline") ?? "[]",
  ) as Array<{
    dados: DadosJob;
    duracaoVideo: number;
    foto: { nome: string; tipo: string; dados: string };
    video: { nome: string; tipo: string; dados: string } | null;
  }>;
  if (!fila.length || !usuario) return;
  const restantes: typeof fila = [];
  for (const item of fila) {
    try {
      const fotoBlob = await (await fetch(item.foto.dados)).blob();
      const videoBlob = item.video
        ? await (await fetch(item.video.dados)).blob()
        : null;
      await enviarJob(
        item.dados,
        new File([fotoBlob], item.foto.nome, { type: item.foto.tipo }),
        videoBlob && item.video
          ? new File([videoBlob], item.video.nome, { type: item.video.tipo })
          : null,
        item.duracaoVideo,
      );
    } catch {
      restantes.push(item);
    }
  }
  localStorage.setItem("kadra-offline", JSON.stringify(restantes));
  if (restantes.length < fila.length) {
    toast("Criações guardadas foram enviadas para a fila.");
    await carregarJobs();
    renderizar();
  }
}
window.addEventListener("online", () => {
  void sincronizarOffline();
  renderizar();
});
window.addEventListener("offline", () => renderizar());

/* ---------------- fila ---------------- */
function progressoTira(job: Job): string {
  const total = 12;
  const cheios = Math.round((job.progresso / 100) * total);
  return `<div class="progresso-tira" role="progressbar" aria-valuenow="${job.progresso}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso ${job.progresso}%">
    ${Array.from(
      { length: total },
      (_, i) =>
        `<i class="${i < cheios ? "cheio" : i === cheios && job.status === "processando" ? "atual" : ""}"></i>`,
    ).join("")}
  </div>`;
}

function jobHtml(job: Job): string {
  const poster = job.temFoto ? `/api/jobs/${job.id}/arquivo/poster` : "";
  return `<article class="job" data-job="${job.id}">
    ${poster ? `<img class="mini" src="${poster}" alt="" />` : `<div class="mini"></div>`}
    <div>
      <h3>${esc(job.prompt)}</h3>
      <div class="meta">${esc(modeloNome(job.modelo))} · ${esc(job.formato)} · ${job.duracao}s · ${esc(MOVIMENTO_ROTULO[job.movimento] ?? job.movimento)} · ${job.custo} créditos${job.provedor === "simulador" ? " · simulador" : ""}</div>
      <div style="margin-top:8px"><span class="status ${job.status}"><span class="ponto"></span>${STATUS_ROTULO[job.status] ?? job.status}${job.status === "processando" || job.status === "na_fila" ? ` · ${job.progresso}%` : ""}</span>
      ${job.status === "pronto" ? `<span class="meta"> · expira em ${diasRestantes(job.expiraEm)}d</span>` : ""}
      ${job.erro ? `<div class="erro-campo" style="margin-top:6px">${esc(job.erro)}</div>` : ""}</div>
      ${["na_fila", "processando"].includes(job.status) ? progressoTira(job) : ""}
    </div>
    <div class="job-acoes">
      ${job.status === "pronto" ? `<button class="btn btn-acao btn-pequeno" data-ver="${job.id}">Assistir</button>` : ""}
      ${["na_fila", "processando"].includes(job.status) ? `<button class="btn btn-pequeno" data-cancelar="${job.id}">Cancelar</button>` : ""}
      ${["erro", "cancelado", "pronto"].includes(job.status) ? `<button class="btn btn-pequeno" data-repetir="${job.id}">Gerar de novo</button>` : ""}
    </div></article>`;
}

function ligarAcoesJob(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLButtonElement>("[data-ver]").forEach((b) =>
    b.addEventListener("click", () => {
      const job = jobs.find((j) => j.id === b.dataset.ver);
      if (job) abrirPlayer(job);
    }),
  );
  raiz.querySelectorAll<HTMLButtonElement>("[data-cancelar]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        const r = await api<{ job: Job }>(
          `/api/jobs/${b.dataset.cancelar}/cancelar`,
          { method: "POST", body: "{}" },
        );
        substituirJob(r.job);
        if (usuario) usuario.creditos += r.job.custo;
        toast("Cancelado. Créditos estornados.");
        renderizar();
      } catch (err) {
        toast((err as Error).message, true);
      }
    }),
  );
  raiz.querySelectorAll<HTMLButtonElement>("[data-repetir]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        const r = await api<{ job: Job }>(
          `/api/jobs/${b.dataset.repetir}/repetir`,
          { method: "POST", body: "{}" },
        );
        jobs = [r.job, ...jobs];
        if (usuario) usuario.creditos -= r.job.custo;
        toast("Nova geração na fila.");
        location.hash = "#/fila";
        renderizar();
      } catch (err) {
        toast((err as Error).message, true);
      }
    }),
  );
}

function telaFila() {
  rota = "fila";
  const pendentesOffline = (
    JSON.parse(localStorage.getItem("kadra-offline") ?? "[]") as unknown[]
  ).length;
  const lista = jobs.filter((j) => j.status !== "expirado");
  app.innerHTML = shell(`
    ${cabecalho("Fila", "Status ao vivo de cada geração. Pode fechar o app: o trabalho continua.")}
    ${pendentesOffline ? `<p class="banner-offline" style="border-radius:10px;margin-bottom:18px">${pendentesOffline} criação(ões) guardada(s) no aparelho, aguardando conexão.</p>` : ""}
    ${
      lista.length
        ? `<div class="job-lista">${lista.map(jobHtml).join("")}</div>`
        : `<div class="vazio-estado"><strong>Nenhuma geração ainda</strong>Envie uma foto e a primeira cena entra na fila.<br><br><a class="btn btn-acao" href="#/criar">Criar vídeo</a></div>`
    }`);
  ligarShell();
  ligarAcoesJob(app);
}

/* ---------------- biblioteca ---------------- */
let filtroStatus = "todos";
let buscaBiblio = "";

function telaBiblioteca() {
  rota = "biblioteca";
  const prontos = jobs.filter(
    (j) =>
      (filtroStatus === "todos"
        ? j.status === "pronto"
        : j.status === filtroStatus) &&
      j.prompt.toLowerCase().includes(buscaBiblio.toLowerCase()),
  );
  app.innerHTML = shell(`
    ${cabecalho("Biblioteca", `Cenas prontas para assistir, baixar e compartilhar. Arquivos somem após ${cfg?.retencaoDias ?? 7} dias.`)}
    <div class="ferramentas">
      <input class="busca" type="search" id="busca" placeholder="Buscar pela descrição da cena" value="${esc(buscaBiblio)}" aria-label="Buscar na biblioteca" />
      ${comboHtml(
        "filtro",
        [
          { valor: "todos", rotulo: "Prontos" },
          { valor: "processando", rotulo: "Processando" },
          { valor: "na_fila", rotulo: "Na fila" },
          { valor: "erro", rotulo: "Com erro" },
        ],
        filtroStatus,
      )}
    </div>
    ${
      prontos.length
        ? `<div class="biblio">${prontos
            .map(
              (job) => `
        <button class="biblio-item" data-ver="${job.id}">
          <span class="selo">${STATUS_ROTULO[job.status]}${job.status === "pronto" ? ` · ${diasRestantes(job.expiraEm)}d` : ""}</span>
          <span class="midia" style="display:block">
            <img src="/api/jobs/${job.id}/arquivo/poster" alt="" loading="lazy" />
            ${job.temResultado ? `<video src="/api/jobs/${job.id}/arquivo/resultado" muted loop playsinline preload="none"></video>` : ""}
          </span>
          <span class="legenda"><strong>${esc(job.prompt)}</strong>
          <span>${esc(modeloNome(job.modelo))} · ${esc(job.formato)} · ${dataCurta(job.criadoEm)}</span></span>
        </button>`,
            )
            .join("")}</div>`
        : `<div class="vazio-estado"><strong>Nada por aqui</strong>${buscaBiblio ? "Nenhuma cena combina com a busca." : "Cenas prontas aparecem nesta grade."}<br><br><a class="btn btn-acao" href="#/criar">Criar vídeo</a></div>`
    }`);
  ligarShell();
  ligarAcoesJob(app);
  ligarCombos(app, (_id, valor) => {
    filtroStatus = valor;
    telaBiblioteca();
  });
  const busca = document.getElementById("busca") as HTMLInputElement;
  busca.addEventListener("input", () => {
    buscaBiblio = busca.value;
    const pos = busca.selectionStart;
    telaBiblioteca();
    const nova = document.getElementById("busca") as HTMLInputElement;
    nova.focus();
    nova.setSelectionRange(pos, pos);
  });
  app.querySelectorAll<HTMLElement>(".biblio-item").forEach((item) => {
    const video = item.querySelector("video");
    if (!video) return;
    item.addEventListener("mouseenter", () => {
      void video.play().catch(() => undefined);
    });
    item.addEventListener("mouseleave", () => {
      video.pause();
      video.currentTime = 0;
    });
  });
}

function abrirPlayer(job: Job) {
  const linkPublico = `${location.origin}/#/v/${job.shareToken}`;
  const modal = abrirModal(
    `
    <h2>${esc(job.prompt)}</h2>
    <p style="color:var(--tinta-2);margin:0 0 20px">${esc(modeloNome(job.modelo))} · ${esc(job.formato)} · ${job.duracao}s · ${job.provedor === "simulador" ? "simulador (modo teste)" : "fal.ai"} · expira em ${diasRestantes(job.expiraEm)} dias</p>
    <div class="player-wrap">
      <video src="/api/jobs/${job.id}/arquivo/resultado" poster="/api/jobs/${job.id}/arquivo/poster" controls autoplay loop playsinline></video>
      <div>
        <p style="margin-top:0;color:var(--tinta-2)">Baixe o arquivo ou envie o link. O link público expira junto com o arquivo.</p>
        <div class="player-acoes">
          <a class="btn btn-acao" href="/api/jobs/${job.id}/arquivo/resultado?baixar=1" download>Baixar vídeo</a>
          <button class="btn" id="compartilhar">Compartilhar</button>
          <button class="btn" id="repetir-modal">Gerar de novo</button>
          <button class="btn btn-fantasma" id="excluir-modal" style="color:var(--lapis-escuro)">Excluir</button>
        </div>
        <div class="campo" style="margin-top:22px"><label for="link-publico">Link público</label>
          <input id="link-publico" type="text" readonly value="${esc(linkPublico)}" /></div>
      </div>
    </div>`,
    true,
  );
  modal.querySelector("#compartilhar")?.addEventListener("click", async () => {
    const dados = { title: "Kadra", text: job.prompt, url: linkPublico };
    if (navigator.share) {
      await navigator.share(dados).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(linkPublico).catch(() => undefined);
      toast("Link copiado.");
    }
  });
  modal.querySelector("#repetir-modal")?.addEventListener("click", async () => {
    fecharModal();
    try {
      const r = await api<{ job: Job }>(`/api/jobs/${job.id}/repetir`, {
        method: "POST",
        body: "{}",
      });
      jobs = [r.job, ...jobs];
      if (usuario) usuario.creditos -= r.job.custo;
      location.hash = "#/fila";
      renderizar();
    } catch (err) {
      toast((err as Error).message, true);
    }
  });
  modal.querySelector("#excluir-modal")?.addEventListener("click", () => {
    const confirmacao = abrirModal(`
      <h2>Excluir esta cena?</h2>
      <p style="color:var(--tinta-2)">Foto, vídeo e link público somem na hora. Não dá para desfazer.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px">
        <button class="btn btn-acao" id="confirmar-excluir">Excluir agora</button>
        <button class="btn" id="voltar-excluir">Voltar</button>
      </div>`);
    confirmacao
      .querySelector("#voltar-excluir")
      ?.addEventListener("click", () => abrirPlayer(job));
    confirmacao
      .querySelector("#confirmar-excluir")
      ?.addEventListener("click", async () => {
        await api(`/api/jobs/${job.id}`, { method: "DELETE" }).catch(
          () => undefined,
        );
        jobs = jobs.filter((j) => j.id !== job.id);
        fecharModal();
        toast("Cena excluída.");
        renderizar();
      });
  });
}

/* ---------------- créditos ---------------- */
interface CreditosResp {
  creditos: number;
  pedidos: Pedido[];
  extrato: Array<{ delta: number; motivo: string; criado_em: string }>;
}
let creditosCache: CreditosResp | null = null;

async function telaCreditos() {
  rota = "creditos";
  app.innerHTML = shell(
    `${cabecalho("Créditos", "Saldo, planos e histórico. Pagamento de demonstração, sem cobrança real.")}<p>Carregando…</p>`,
  );
  ligarShell();
  try {
    creditosCache = await api<CreditosResp>("/api/creditos");
    if (usuario) usuario.creditos = creditosCache.creditos;
  } catch (err) {
    toast((err as Error).message, true);
    return;
  }
  const c = creditosCache;
  app.innerHTML = shell(`
    ${cabecalho("Créditos", "Saldo, planos e histórico. Pagamento de demonstração, sem cobrança real.")}
    <section class="cartao" style="margin-bottom:22px">
      <div class="saldo-grande">${c.creditos}</div>
      <p style="color:var(--tinta-2);margin:6px 0 0">créditos disponíveis · geração de 5s a partir de 4 créditos</p>
    </section>
    <div class="planos-grade" style="margin:0 0 26px">${(cfg?.planos ?? []).map((p) => planoHtml(p)).join("")}</div>
    <section class="cartao" style="margin-bottom:22px">
      <h2 style="font-size:24px;margin-bottom:8px">Pedidos</h2>
      ${
        c.pedidos.length
          ? `<div style="overflow:auto"><table class="tabela">
        <thead><tr><th>Recibo</th><th>Plano</th><th>Valor</th><th>Pagamento</th><th>Status</th><th></th></tr></thead>
        <tbody>${c.pedidos
          .map(
            (p) => `<tr>
          <td class="mono">${esc(p.recibo)}</td>
          <td>${esc(p.planoNome)} · ${p.creditos} créditos</td>
          <td>${reais(p.totalCentavos)}${p.restanteCentavos ? `<br><small style="color:var(--tinta-3)">restam ${reais(p.restanteCentavos)}${p.venceEm ? ` até ${dataCurta(p.venceEm)}` : ""}</small>` : ""}</td>
          <td>${p.metodo === "cartao" ? `Cartão ${p.parcelas}x` : p.metodo === "pix" ? "Pix" : "Boleto"}</td>
          <td><span class="pilula ${p.status}">${p.status === "pago" ? "Pago" : "Parcial"}</span></td>
          <td style="white-space:nowrap">
            <button class="btn btn-pequeno" data-recibo="${p.id}">Recibo</button>
            ${p.status === "parcial" ? `<button class="btn btn-acao btn-pequeno" data-quitar="${p.id}">Pagar restante</button>` : ""}
          </td></tr>`,
          )
          .join("")}</tbody></table></div>`
          : `<p style="color:var(--tinta-2)">Nenhum pedido ainda. Escolha um plano acima.</p>`
      }
    </section>
    <section class="cartao">
      <h2 style="font-size:24px;margin-bottom:8px">Extrato</h2>
      ${
        c.extrato.length
          ? `<table class="tabela"><tbody>${c.extrato
              .map(
                (e) => `<tr>
        <td>${esc(rotuloMotivo(e.motivo))}</td><td>${dataCurta(e.criado_em)}</td>
        <td style="text-align:right;font-weight:800;color:${e.delta >= 0 ? "var(--ok)" : "var(--lapis-escuro)"}">${e.delta >= 0 ? "+" : ""}${e.delta}</td>
      </tr>`,
              )
              .join("")}</tbody></table>`
          : `<p style="color:var(--tinta-2)">Sem movimentações.</p>`
      }
    </section>`);
  ligarShell();
  ligarPlanos(app);
  app.querySelectorAll<HTMLButtonElement>("[data-recibo]").forEach((b) =>
    b.addEventListener("click", () => {
      const pedido = c.pedidos.find((p) => p.id === b.dataset.recibo);
      if (pedido) abrirRecibo(pedido);
    }),
  );
  app.querySelectorAll<HTMLButtonElement>("[data-quitar]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        await api(`/api/creditos/pedidos/${b.dataset.quitar}/quitar`, {
          method: "POST",
          body: "{}",
        });
        toast("Restante quitado (demo). Pedido pago.");
        void telaCreditos();
      } catch (err) {
        toast((err as Error).message, true);
      }
    }),
  );
}

function rotuloMotivo(motivo: string): string {
  if (motivo === "boas-vindas") return "Créditos de boas-vindas";
  if (motivo === "geracao") return "Geração de vídeo";
  if (motivo === "estorno") return "Estorno de geração";
  if (motivo.startsWith("plano-")) return `Plano ${motivo.slice(6)}`;
  return motivo;
}

function abrirRecibo(p: Pedido) {
  abrirModal(`
    <p class="mono" style="color:var(--tinta-3);margin:0">RECIBO ${esc(p.recibo)} · DEMO</p>
    <h2 style="margin-top:8px">Plano ${esc(p.planoNome)}</h2>
    <div class="resumo-valores" style="margin-top:18px">
      <div class="linha"><span>Créditos</span><strong>${p.creditos}</strong></div>
      <div class="linha"><span>Total</span><strong>${reais(p.totalCentavos)}</strong></div>
      <div class="linha"><span>Pago</span><strong>${reais(p.pagoCentavos)}</strong></div>
      ${p.restanteCentavos ? `<div class="linha"><span>Restante</span><strong>${reais(p.restanteCentavos)}${p.venceEm ? ` até ${dataCurta(p.venceEm)}` : ""}</strong></div>` : ""}
      <div class="linha"><span>Forma</span><strong>${p.metodo === "cartao" ? `Cartão em ${p.parcelas}x` : p.metodo === "pix" ? "Pix" : "Boleto"}</strong></div>
      <div class="linha total"><span>Status</span><span>${p.status === "pago" ? "Pago" : "Parcial"}</span></div>
    </div>
    <p style="color:var(--tinta-3);font-size:14px">Pagamento de demonstração: nenhuma cobrança real foi feita.</p>
    <button class="btn btn-escuro" onclick="window.print()">Imprimir recibo</button>`);
}

function abrirCheckout(planoId: string) {
  const encontrado = cfg?.planos.find((p) => p.id === planoId);
  if (!encontrado) return;
  const plano: Plano = encontrado;
  let metodo: "pix" | "cartao" | "boleto" = "pix";
  let parcial = false;
  const modal = abrirModal(`
    <p class="mono" style="color:var(--tinta-3);margin:0">CHECKOUT DEMO · SEM COBRANÇA REAL</p>
    <h2 style="margin-top:8px">${esc(plano.nome)} · ${plano.creditos} créditos</h2>
    <div class="campo" style="margin-top:20px"><label>Forma de pagamento</label>
      <div class="segmentado" id="metodos">
        <button type="button" data-metodo="pix" class="ativo">Pix</button>
        <button type="button" data-metodo="cartao">Cartão</button>
        <button type="button" data-metodo="boleto">Boleto</button>
      </div></div>
    <div class="campo" id="campo-parcelas" hidden><label>Parcelas</label>
      ${comboHtml(
        "parcelas",
        Array.from({ length: 12 }, (_, i) => {
          const n = i + 1;
          return {
            valor: String(n),
            rotulo: `${n}x de ${reais(Math.ceil(plano.precoCentavos / n))}`,
            detalhe: n === 1 ? "à vista no cartão" : "sem juros (demo)",
          };
        }).filter((o) => plano.precoCentavos / Number(o.valor) >= 500),
        "1",
      )}</div>
    <div class="alternar">
      <div><strong>Pagar metade agora</strong><br><span style="color:var(--tinta-3);font-size:14px">Restante em 7 dias, créditos liberados já.</span></div>
      <button type="button" role="switch" aria-checked="false" id="parcial" aria-label="Pagar metade agora"></button>
    </div>
    <div class="resumo-valores" id="resumo-checkout"></div>
    <p class="erro-campo" id="erro-checkout" role="alert"></p>
    <button class="btn btn-acao" id="confirmar-checkout" style="width:100%;margin-top:16px">Confirmar (demo)</button>`);
  ligarCombos(modal, atualizarResumo);
  function atualizarResumo() {
    const parcelas =
      metodo === "cartao" ? Number(valorCombo("parcelas") || 1) : 1;
    const agora = parcial
      ? Math.ceil(plano.precoCentavos / 2)
      : plano.precoCentavos;
    const restante = plano.precoCentavos - agora;
    (modal.querySelector("#resumo-checkout") as HTMLElement).innerHTML = `
      <div class="linha"><span>Total</span><strong>${reais(plano.precoCentavos)}</strong></div>
      <div class="linha"><span>Agora${parcelas > 1 ? ` em ${parcelas}x de ${reais(Math.ceil(agora / parcelas))}` : ""}</span><strong>${reais(agora)}</strong></div>
      ${restante ? `<div class="linha"><span>Restante em 7 dias</span><strong>${reais(restante)}</strong></div>` : ""}
      <div class="linha total"><span>Créditos liberados</span><span>${plano.creditos}</span></div>`;
  }
  modal.querySelectorAll<HTMLButtonElement>("[data-metodo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      metodo = btn.dataset.metodo as typeof metodo;
      modal
        .querySelectorAll("[data-metodo]")
        .forEach((b) => b.classList.toggle("ativo", b === btn));
      (modal.querySelector("#campo-parcelas") as HTMLElement).hidden =
        metodo !== "cartao";
      atualizarResumo();
    });
  });
  modal.querySelector("#parcial")?.addEventListener("click", (e) => {
    parcial = !parcial;
    (e.currentTarget as HTMLElement).setAttribute(
      "aria-checked",
      String(parcial),
    );
    atualizarResumo();
  });
  atualizarResumo();
  modal
    .querySelector("#confirmar-checkout")
    ?.addEventListener("click", async (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = "Confirmando…";
      try {
        const r = await api<{ pedido: Pedido; creditos: number }>(
          "/api/creditos/checkout",
          {
            method: "POST",
            body: JSON.stringify({
              plano: plano.id,
              metodo,
              parcelas:
                metodo === "cartao" ? Number(valorCombo("parcelas") || 1) : 1,
              parcial,
            }),
          },
        );
        if (usuario) usuario.creditos = r.creditos;
        fecharModal();
        toast(`Créditos liberados. Saldo: ${r.creditos}.`);
        abrirRecibo(r.pedido);
        if (rota === "creditos") void telaCreditos();
        else renderizar();
      } catch (err) {
        (modal.querySelector("#erro-checkout") as HTMLElement).textContent = (
          err as Error
        ).message;
        btn.disabled = false;
        btn.textContent = "Confirmar (demo)";
      }
    });
}

/* ---------------- página pública ---------------- */
async function telaPublica(token: string) {
  rota = "publico";
  app.innerHTML = `<main class="publico">${marcaHtml()}<p>Carregando cena…</p></main>`;
  try {
    const r = await api<{ job: Job }>(`/api/publico/video/${token}`);
    const job = r.job;
    app.innerHTML = `<main class="publico">
      <header style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
        ${marcaHtml()}<a class="btn btn-acao btn-pequeno" href="#/criar">Criar vídeo</a></header>
      <h1 style="font-size:clamp(30px,5vw,52px);margin-top:36px">${esc(job.prompt)}</h1>
      <p style="color:var(--tinta-2)">${esc(modeloNome(job.modelo))} · ${esc(job.formato)} · ${job.duracao}s · link expira em ${diasRestantes(job.expiraEm)} dias</p>
      <div class="player-wrap">
        <video src="/api/publico/arquivo/${token}/resultado" poster="/api/publico/arquivo/${token}/poster" controls autoplay loop playsinline></video>
        <div><p style="margin-top:0;color:var(--tinta-2)">Cena gerada a partir de uma foto, na fila da Kadra.</p>
          <div class="player-acoes">
            <a class="btn btn-acao" href="/api/publico/arquivo/${token}/resultado?baixar=1" download>Baixar vídeo</a>
            <button class="btn" id="compartilhar-publico">Compartilhar</button>
          </div></div>
      </div></main>`;
    document
      .getElementById("compartilhar-publico")
      ?.addEventListener("click", async () => {
        if (navigator.share)
          await navigator
            .share({ title: "Kadra", text: job.prompt, url: location.href })
            .catch(() => undefined);
        else {
          await navigator.clipboard
            .writeText(location.href)
            .catch(() => undefined);
          toast("Link copiado.");
        }
      });
  } catch {
    app.innerHTML = `<main class="publico">${marcaHtml()}
      <div class="vazio-estado" style="margin-top:36px"><strong>Link expirado</strong>
      Arquivos são excluídos automaticamente após ${cfg?.retencaoDias ?? 7} dias.<br><br>
      <a class="btn btn-acao" href="#/criar">Criar vídeo</a></div></main>`;
  }
}

/* ---------------- dados / rotas ---------------- */
function substituirJob(job: Job) {
  const i = jobs.findIndex((j) => j.id === job.id);
  if (i >= 0) jobs[i] = job;
  else jobs = [job, ...jobs];
}

async function carregarJobs() {
  if (!usuario) return;
  const r = await api<{ jobs: Job[]; creditos: number }>("/api/jobs");
  jobs = r.jobs;
  usuario.creditos = r.creditos;
}

function conectarSse() {
  if (sse || !usuario) return;
  sse = new EventSource("/api/jobs/stream");
  sse.onmessage = (e) => {
    try {
      const dados = JSON.parse(e.data) as { tipo: string; job?: Job };
      if (dados.tipo === "job" && dados.job) {
        const anterior = jobs.find((j) => j.id === dados.job?.id);
        substituirJob(dados.job);
        if (dados.job.status === "pronto" && anterior?.status !== "pronto") {
          toast("Cena pronta na biblioteca.");
          void carregarJobs().then(renderizar);
        } else if (["fila", "biblioteca"].includes(rota)) {
          renderizar();
        } else {
          renderizar();
        }
      }
    } catch {
      /* ping */
    }
  };
  sse.onerror = () => {
    sse?.close();
    sse = null;
    setTimeout(conectarSse, 5000);
  };
}

function renderizar() {
  const hash = location.hash.replace(/^#\//, "") || "";
  const [pagina, parametro] = hash.split("/");
  window.clearInterval(timerTc);
  if (pagina === "v" && parametro) {
    void telaPublica(parametro);
    return;
  }
  if (pagina === "entrar") {
    telaEntrar(false);
    return;
  }
  if (pagina === "cadastro") {
    telaEntrar(true);
    return;
  }
  if (["criar", "fila", "biblioteca", "creditos"].includes(pagina)) {
    if (!usuario) {
      telaEntrar(false);
      return;
    }
    if (pagina === "criar") telaCriar();
    else if (pagina === "fila") telaFila();
    else if (pagina === "biblioteca") telaBiblioteca();
    else void telaCreditos();
    return;
  }
  telaInicio();
}

window.addEventListener("hashchange", renderizar);
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  instalarEvento = e;
  if (rota === "inicio") telaInicio();
});

async function iniciar() {
  cfg = await api<Config>("/api/config").catch(() => null);
  const eu = await api<{ usuario: Usuario }>("/api/auth/eu").catch(() => null);
  if (eu) {
    usuario = eu.usuario;
    await carregarJobs().catch(() => undefined);
    conectarSse();
    void sincronizarOffline();
  }
  renderizar();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
}

void iniciar();
