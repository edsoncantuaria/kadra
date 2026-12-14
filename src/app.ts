import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { extname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  conferirSenha,
  hashSenha,
  hashToken,
  novoId,
  novoToken,
} from "./auth.js";
import { modoTeste, type Config } from "./config.js";
import {
  abrirDb,
  agora,
  somarDias,
  type Job,
  type Order,
  type User,
} from "./db.js";
import {
  custoCreditos,
  duracaoMp4,
  FORMATOS,
  LIMITE_FOTO_BYTES,
  LIMITE_VIDEO_BYTES,
  LIMITE_VIDEO_SEGUNDOS,
  MODELOS,
  MOVIMENTOS,
  PLANOS,
  tipoFoto,
  tipoVideo,
  validarPagamento,
  valoresPagamento,
} from "./domain.js";
import { buscarJwks, FalClient, verificarAssinaturaWebhook } from "./fal.js";
import {
  gerarPosterSeed,
  gerarVideoSeed,
  renderizarSimulado,
} from "./simulator.js";

export interface AppDeps {
  cfg: Config;
  fal?: FalClient;
  buscarChaves?: () => Promise<Array<{ x?: string }>>;
  fetchFn?: typeof fetch;
}

const COOKIE = "kadra_sessao";

export function criarApp(deps: AppDeps) {
  const { cfg } = deps;
  const db: DatabaseSync = abrirDb(cfg.dataDir);
  const fal = deps.fal ?? (cfg.falKey ? new FalClient(cfg.falKey) : null);
  const fetchFn = deps.fetchFn ?? fetch;
  const ouvintes = new Map<string, Set<(payload: string) => void>>();

  function emitir(userId: string, job: Job) {
    const set = ouvintes.get(userId);
    if (!set) return;
    const payload = JSON.stringify({ tipo: "job", job: jobPublico(job) });
    for (const fn of set) fn(payload);
  }

  function jobPorId(id: string): Job | undefined {
    return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as
      Job | undefined;
  }

  function atualizarJob(id: string, campos: Partial<Job>) {
    const chaves = Object.keys(campos);
    if (chaves.length === 0) return jobPorId(id);
    const sql = `UPDATE jobs SET ${chaves.map((c) => `${c} = ?`).join(", ")}, atualizado_em = ? WHERE id = ?`;
    db.prepare(sql).run(
      ...chaves.map((c) => (campos as Record<string, unknown>)[c] as never),
      agora(),
      id,
    );
    const job = jobPorId(id);
    if (job) emitir(job.user_id, job);
    return job;
  }

  function moverCreditos(
    userId: string,
    delta: number,
    motivo: string,
    ref?: string,
  ) {
    db.prepare("UPDATE users SET creditos = creditos + ? WHERE id = ?").run(
      delta,
      userId,
    );
    db.prepare(
      "INSERT INTO credit_ledger (id, user_id, delta, motivo, ref, criado_em) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(novoId("led"), userId, delta, motivo, ref ?? null, agora());
  }

  function estornarSePreciso(job: Job) {
    const ja = db
      .prepare(
        "SELECT id FROM credit_ledger WHERE ref = ? AND motivo = 'estorno'",
      )
      .get(job.id);
    if (!ja) moverCreditos(job.user_id, job.custo, "estorno", job.id);
  }

  function falharJob(job: Job, erro: string) {
    estornarSePreciso(job);
    atualizarJob(job.id, { status: "erro", erro, progresso: 0 });
  }

  async function concluirComVideo(job: Job, videoUrl: string) {
    const dir = join(cfg.dataDir, "arquivos", job.id);
    mkdirSync(dir, { recursive: true });
    const destino = join(dir, "resultado.mp4");
    const res = await fetchFn(videoUrl);
    if (!res.ok) throw new Error("Falha ao baixar o resultado do provedor.");
    writeFileSync(destino, Buffer.from(await res.arrayBuffer()));
    atualizarJob(job.id, {
      status: "pronto",
      progresso: 100,
      resultado_path: destino,
      poster_path: job.foto_path,
      erro: null,
    });
  }

  async function enviarParaFal(job: Job) {
    if (!fal) return;
    const modelo = MODELOS.find((m) => m.id === job.modelo) ?? MODELOS[0];
    const base = cfg.publicUrl;
    const imageUrl = `${base}/api/publico/arquivo/${job.share_token}/foto`;
    const webhookUrl = base ? `${base}/api/webhooks/fal` : undefined;
    let ultimoErro: Error | null = null;
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      try {
        const { requestId } = await fal.submit(modelo, {
          prompt: job.prompt,
          imageUrl,
          videoUrl: job.movimento_path
            ? `${base}/api/publico/arquivo/${job.share_token}/movimento`
            : undefined,
          formato: job.formato,
          duracao: job.duracao,
          movimento: job.movimento,
          webhookUrl,
        });
        atualizarJob(job.id, {
          request_id: requestId,
          status: "na_fila",
          tentativas: tentativa,
        });
        return;
      } catch (err) {
        ultimoErro = err as Error;
        atualizarJob(job.id, { tentativas: tentativa });
        if (tentativa < 3)
          await new Promise((r) => setTimeout(r, tentativa * 800));
      }
    }
    falharJob(
      jobPorId(job.id) ?? job,
      ultimoErro?.message ?? "Falha no envio.",
    );
  }

  const renderizando = new Set<string>();

  async function avancarSimulador(job: Job) {
    if (renderizando.has(job.id)) return;
    const decorrido = Date.now() - new Date(job.criado_em).getTime();
    const fracao = Math.min(decorrido / cfg.simMs, 1);
    if (fracao < 0.25) {
      atualizarJob(job.id, {
        status: "na_fila",
        progresso: Math.round(fracao * 100),
      });
      return;
    }
    if (fracao < 1) {
      atualizarJob(job.id, {
        status: "processando",
        progresso: Math.round(fracao * 100),
      });
      return;
    }
    const dir = join(cfg.dataDir, "arquivos", job.id);
    mkdirSync(dir, { recursive: true });
    const saida = join(dir, "resultado.mp4");
    const poster = join(dir, "poster.jpg");
    renderizando.add(job.id);
    try {
      await renderizarSimulado({
        fotoPath: job.foto_path ?? "",
        movimentoPath: job.movimento_path,
        formato: job.formato,
        duracao: job.duracao,
        movimento: job.movimento,
        saidaPath: saida,
        posterPath: poster,
      });
      const atual = jobPorId(job.id);
      if (atual && atual.status !== "cancelado") {
        atualizarJob(job.id, {
          status: "pronto",
          progresso: 100,
          resultado_path: saida,
          poster_path: poster,
          erro: null,
        });
      }
    } catch {
      falharJob(
        jobPorId(job.id) ?? job,
        "Simulador não conseguiu montar o vídeo. Créditos estornados.",
      );
    } finally {
      renderizando.delete(job.id);
    }
  }

  async function avancarFal(job: Job) {
    if (!fal || !job.request_id) return;
    const modelo = MODELOS.find((m) => m.id === job.modelo) ?? MODELOS[0];
    try {
      const status = await fal.status(modelo, job.request_id);
      if (status.status === "IN_QUEUE") {
        atualizarJob(job.id, { status: "na_fila", progresso: 10 });
      } else if (status.status === "IN_PROGRESS") {
        atualizarJob(job.id, {
          status: "processando",
          progresso: Math.max(job.progresso, 55),
        });
      } else if (status.status === "COMPLETED") {
        const { videoUrl } = await fal.result(modelo, job.request_id);
        await concluirComVideo(job, videoUrl);
      }
    } catch (err) {
      const idade = Date.now() - new Date(job.criado_em).getTime();
      if (idade > 30 * 60 * 1000) {
        falharJob(job, `Tempo esgotado no provedor. ${(err as Error).message}`);
      }
    }
  }

  function expurgarExpirados() {
    const vencidos = db
      .prepare(
        "SELECT * FROM jobs WHERE expira_em <= ? AND status NOT IN ('expirado')",
      )
      .all(agora()) as unknown as Job[];
    for (const job of vencidos) {
      rmSync(join(cfg.dataDir, "arquivos", job.id), {
        recursive: true,
        force: true,
      });
      atualizarJob(job.id, {
        status: "expirado",
        foto_path: null,
        movimento_path: null,
        resultado_path: null,
        poster_path: null,
      });
    }
    return vencidos.length;
  }

  async function tick() {
    expurgarExpirados();
    const ativos = db
      .prepare("SELECT * FROM jobs WHERE status IN ('na_fila', 'processando')")
      .all() as unknown as Job[];
    for (const job of ativos) {
      if (job.provedor === "simulador") await avancarSimulador(job);
      else await avancarFal(job);
    }
  }

  const timer = setInterval(
    () => {
      void tick().catch(() => undefined);
    },
    Math.min(cfg.pollMs, 1500),
  );
  timer.unref?.();

  function usuarioDaSessao(c: Context): User | null {
    const token = getCookie(c, COOKIE);
    if (!token) return null;
    const row = db
      .prepare(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expira_em > ?",
      )
      .get(hashToken(token), agora()) as unknown as User | undefined;
    return row ?? null;
  }

  function abrirSessao(c: Context, userId: string) {
    const token = novoToken();
    db.prepare(
      "INSERT INTO sessions (token_hash, user_id, expira_em) VALUES (?, ?, ?)",
    ).run(hashToken(token), userId, somarDias(agora(), 30));
    setCookie(c, COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  }

  function jobPublico(job: Job) {
    return {
      id: job.id,
      prompt: job.prompt,
      modelo: job.modelo,
      formato: job.formato,
      duracao: job.duracao,
      movimento: job.movimento,
      status: job.status,
      progresso: job.progresso,
      provedor: job.provedor,
      custo: job.custo,
      erro: job.erro,
      temFoto: Boolean(job.foto_path),
      temMovimento: Boolean(job.movimento_path),
      temResultado: Boolean(job.resultado_path),
      shareToken: job.share_token,
      criadoEm: job.criado_em,
      expiraEm: job.expira_em,
    };
  }

  function usuarioPublico(u: User) {
    return { id: u.id, nome: u.nome, email: u.email, creditos: u.creditos };
  }

  const app = new Hono();

  app.get("/api/health", (c) =>
    c.json({ ok: true, modoTeste: modoTeste(cfg), servico: "kadra" }),
  );

  app.get("/api/config", (c) =>
    c.json({
      modoTeste: modoTeste(cfg),
      retencaoDias: cfg.retentionDays,
      limiteDiario: cfg.dailyLimit,
      modelos: MODELOS.map((m) => ({
        id: m.id,
        nome: m.nome,
        descricao: m.descricao,
        custo5: custoCreditos(m.id, 5),
        custo10: custoCreditos(m.id, 10),
      })),
      planos: PLANOS,
    }),
  );

  const cadastroSchema = z.object({
    nome: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    senha: z.string().min(8).max(120),
  });

  app.post("/api/auth/cadastro", async (c) => {
    const parsed = cadastroSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json(
        { erro: "Nome, e-mail válido e senha com 8+ caracteres." },
        400,
      );
    const { nome, email, senha } = parsed.data;
    const existe = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email.toLowerCase());
    if (existe) return c.json({ erro: "E-mail já cadastrado." }, 409);
    const id = novoId("usr");
    db.prepare(
      "INSERT INTO users (id, nome, email, senha_hash, creditos, criado_em) VALUES (?, ?, ?, ?, 0, ?)",
    ).run(id, nome, email.toLowerCase(), hashSenha(senha), agora());
    moverCreditos(id, 8, "boas-vindas");
    abrirSessao(c, id);
    const user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(id) as unknown as User;
    return c.json({ usuario: usuarioPublico(user) }, 201);
  });

  app.post("/api/auth/entrar", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      email?: string;
      senha?: string;
    };
    const user = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(String(body.email ?? "").toLowerCase()) as unknown as
      User | undefined;
    if (!user || !conferirSenha(String(body.senha ?? ""), user.senha_hash)) {
      return c.json({ erro: "E-mail ou senha incorretos." }, 401);
    }
    abrirSessao(c, user.id);
    return c.json({ usuario: usuarioPublico(user) });
  });

  app.post("/api/auth/sair", (c) => {
    const token = getCookie(c, COOKIE);
    if (token)
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(
        hashToken(token),
      );
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/api/auth/eu", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    return c.json({ usuario: usuarioPublico(user) });
  });

  app.get("/api/jobs", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const jobs = db
      .prepare(
        "SELECT * FROM jobs WHERE user_id = ? ORDER BY criado_em DESC LIMIT 100",
      )
      .all(user.id) as unknown as Job[];
    return c.json({ jobs: jobs.map(jobPublico), creditos: user.creditos });
  });

  app.get("/api/jobs/stream", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const stream = new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        const enviar = (payload: string) =>
          controller.enqueue(enc.encode(`data: ${payload}\n\n`));
        enviar(JSON.stringify({ tipo: "conectado" }));
        if (!ouvintes.has(user.id)) ouvintes.set(user.id, new Set());
        ouvintes.get(user.id)?.add(enviar);
        const ping = setInterval(
          () => controller.enqueue(enc.encode(": ping\n\n")),
          25000,
        );
        c.req.raw.signal.addEventListener("abort", () => {
          clearInterval(ping);
          ouvintes.get(user.id)?.delete(enviar);
          try {
            controller.close();
          } catch {
            /* já fechado */
          }
        });
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  });

  app.post("/api/jobs", async (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const form = await c.req.formData().catch(() => null);
    if (!form) return c.json({ erro: "Envio inválido." }, 400);
    const prompt = String(form.get("prompt") ?? "").trim();
    const modeloId = String(form.get("modelo") ?? MODELOS[0].id);
    const formato = String(form.get("formato") ?? "9:16");
    const duracao = Number(form.get("duracao") ?? 5);
    const movimento = String(form.get("movimento") ?? "aproximar");
    const foto = form.get("foto");
    const videoRef = form.get("movimentoVideo");
    const duracaoDeclarada = Number(form.get("movimentoDuracao") ?? 0);

    if (prompt.length < 3 || prompt.length > 500)
      return c.json({ erro: "Descreva a cena em 3 a 500 caracteres." }, 400);
    if (!MODELOS.some((m) => m.id === modeloId))
      return c.json({ erro: "Modelo inválido." }, 400);
    if (!(FORMATOS as readonly string[]).includes(formato))
      return c.json({ erro: "Formato inválido." }, 400);
    if (![5, 10].includes(duracao))
      return c.json({ erro: "Duração de 5 ou 10 segundos." }, 400);
    if (!(MOVIMENTOS as readonly string[]).includes(movimento))
      return c.json({ erro: "Movimento de câmera inválido." }, 400);
    if (!(foto instanceof File))
      return c.json({ erro: "Foto obrigatória." }, 400);
    if (foto.size > LIMITE_FOTO_BYTES)
      return c.json({ erro: "Foto até 10 MB." }, 400);
    const fotoBytes = new Uint8Array(await foto.arrayBuffer());
    const extFoto = tipoFoto(fotoBytes);
    if (!extFoto) return c.json({ erro: "Foto em JPG, PNG ou WebP." }, 400);

    let videoBytes: Uint8Array | null = null;
    let extVideo: string | null = null;
    if (videoRef instanceof File && videoRef.size > 0) {
      if (videoRef.size > LIMITE_VIDEO_BYTES)
        return c.json({ erro: "Vídeo de referência até 30 MB." }, 400);
      videoBytes = new Uint8Array(await videoRef.arrayBuffer());
      extVideo = tipoVideo(videoBytes);
      if (!extVideo) return c.json({ erro: "Vídeo em MP4, WebM ou MOV." }, 400);
      const duracaoReal = extVideo === "webm" ? null : duracaoMp4(videoBytes);
      const duracaoVideo = duracaoReal ?? duracaoDeclarada;
      if (!duracaoVideo || duracaoVideo > LIMITE_VIDEO_SEGUNDOS + 0.5)
        return c.json(
          {
            erro: `Vídeo de referência até ${LIMITE_VIDEO_SEGUNDOS} segundos.`,
          },
          400,
        );
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const doDia = db
      .prepare(
        "SELECT COUNT(*) AS n FROM jobs WHERE user_id = ? AND substr(criado_em, 1, 10) = ? AND status != 'cancelado'",
      )
      .get(user.id, hoje) as { n: number };
    if (doDia.n >= cfg.dailyLimit)
      return c.json(
        { erro: `Limite de ${cfg.dailyLimit} gerações por dia atingido.` },
        429,
      );

    const custo = custoCreditos(modeloId, duracao);
    if (user.creditos < custo)
      return c.json(
        { erro: `Saldo insuficiente: esta geração custa ${custo} créditos.` },
        402,
      );

    const id = novoId("job");
    const dir = join(cfg.dataDir, "arquivos", id);
    mkdirSync(dir, { recursive: true });
    const fotoPath = join(dir, `foto.${extFoto}`);
    writeFileSync(fotoPath, fotoBytes);
    let movimentoPath: string | null = null;
    if (videoBytes && extVideo) {
      movimentoPath = join(dir, `movimento.${extVideo}`);
      writeFileSync(movimentoPath, videoBytes);
    }
    const criado = agora();
    const provedor = modoTeste(cfg) ? "simulador" : "fal";
    db.prepare(
      `INSERT INTO jobs (id, user_id, prompt, modelo, formato, duracao, movimento,
        status, progresso, provedor, request_id, custo, erro, foto_path,
        movimento_path, resultado_path, poster_path, share_token, tentativas,
        criado_em, atualizado_em, expira_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'na_fila', 0, ?, NULL, ?, NULL, ?, ?, NULL, NULL, ?, 0, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      prompt,
      modeloId,
      formato,
      duracao,
      movimento,
      provedor,
      custo,
      fotoPath,
      movimentoPath,
      novoToken(),
      criado,
      criado,
      somarDias(criado, cfg.retentionDays),
    );
    moverCreditos(user.id, -custo, "geracao", id);
    const job = jobPorId(id) as Job;
    emitir(user.id, job);
    if (provedor === "fal") void enviarParaFal(job);
    else void tick().catch(() => undefined);
    return c.json({ job: jobPublico(job) }, 201);
  });

  app.post("/api/jobs/:id/cancelar", async (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const job = jobPorId(c.req.param("id"));
    if (!job || job.user_id !== user.id)
      return c.json({ erro: "Geração não encontrada." }, 404);
    if (!["na_fila", "processando"].includes(job.status))
      return c.json(
        { erro: "Só dá para cancelar na fila ou processando." },
        409,
      );
    if (job.provedor === "fal" && fal && job.request_id) {
      const modelo = MODELOS.find((m) => m.id === job.modelo) ?? MODELOS[0];
      await fal.cancel(modelo, job.request_id);
    }
    estornarSePreciso(job);
    const atualizado = atualizarJob(job.id, {
      status: "cancelado",
      progresso: 0,
    });
    return c.json({ job: atualizado ? jobPublico(atualizado) : null });
  });

  app.post("/api/jobs/:id/repetir", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const job = jobPorId(c.req.param("id"));
    if (!job || job.user_id !== user.id)
      return c.json({ erro: "Geração não encontrada." }, 404);
    if (!job.foto_path || !existsSync(job.foto_path))
      return c.json({ erro: "Foto original já expirou." }, 410);
    if (user.creditos < job.custo)
      return c.json(
        { erro: `Saldo insuficiente: custa ${job.custo} créditos.` },
        402,
      );
    const id = novoId("job");
    const dir = join(cfg.dataDir, "arquivos", id);
    mkdirSync(dir, { recursive: true });
    const fotoPath = join(dir, `foto${extname(job.foto_path)}`);
    writeFileSync(fotoPath, readFileSync(job.foto_path));
    let movimentoPath: string | null = null;
    if (job.movimento_path && existsSync(job.movimento_path)) {
      movimentoPath = join(dir, `movimento${extname(job.movimento_path)}`);
      writeFileSync(movimentoPath, readFileSync(job.movimento_path));
    }
    const criado = agora();
    db.prepare(
      `INSERT INTO jobs (id, user_id, prompt, modelo, formato, duracao, movimento,
        status, progresso, provedor, request_id, custo, erro, foto_path,
        movimento_path, resultado_path, poster_path, share_token, tentativas,
        criado_em, atualizado_em, expira_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'na_fila', 0, ?, NULL, ?, NULL, ?, ?, NULL, NULL, ?, 0, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      job.prompt,
      job.modelo,
      job.formato,
      job.duracao,
      job.movimento,
      job.provedor,
      job.custo,
      fotoPath,
      movimentoPath,
      novoToken(),
      criado,
      criado,
      somarDias(criado, cfg.retentionDays),
    );
    moverCreditos(user.id, -job.custo, "geracao", id);
    const novo = jobPorId(id) as Job;
    emitir(user.id, novo);
    if (novo.provedor === "fal") void enviarParaFal(novo);
    else void tick().catch(() => undefined);
    return c.json({ job: jobPublico(novo) }, 201);
  });

  app.delete("/api/jobs/:id", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const job = jobPorId(c.req.param("id"));
    if (!job || job.user_id !== user.id)
      return c.json({ erro: "Geração não encontrada." }, 404);
    rmSync(join(cfg.dataDir, "arquivos", job.id), {
      recursive: true,
      force: true,
    });
    db.prepare("DELETE FROM jobs WHERE id = ?").run(job.id);
    return c.json({ ok: true });
  });

  const MIME: Record<string, string> = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };

  function servirArquivo(c: Context, path: string | null, baixar = false) {
    if (!path || !existsSync(path))
      return c.json({ erro: "Arquivo não encontrado ou expirado." }, 404);
    const bytes = readFileSync(path);
    const nome = path.split("/").pop() ?? "arquivo";
    return new Response(bytes, {
      headers: {
        "Content-Type":
          MIME[extname(path).toLowerCase()] ?? "application/octet-stream",
        "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename="kadra-${nome}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  app.get("/api/jobs/:id/arquivo/:kind", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const job = jobPorId(c.req.param("id"));
    if (!job || job.user_id !== user.id)
      return c.json({ erro: "Geração não encontrada." }, 404);
    const kind = c.req.param("kind");
    const path =
      kind === "foto"
        ? job.foto_path
        : kind === "poster"
          ? (job.poster_path ?? job.foto_path)
          : kind === "movimento"
            ? job.movimento_path
            : kind === "resultado"
              ? job.resultado_path
              : null;
    return servirArquivo(c, path, c.req.query("baixar") === "1");
  });

  app.get("/api/publico/video/:token", (c) => {
    const job = db
      .prepare("SELECT * FROM jobs WHERE share_token = ?")
      .get(c.req.param("token")) as unknown as Job | undefined;
    if (!job || job.status === "expirado")
      return c.json({ erro: "Link expirado ou inválido." }, 404);
    return c.json({ job: { ...jobPublico(job), shareToken: job.share_token } });
  });

  app.get("/api/publico/arquivo/:token/:kind", (c) => {
    const job = db
      .prepare("SELECT * FROM jobs WHERE share_token = ?")
      .get(c.req.param("token")) as unknown as Job | undefined;
    if (!job || job.status === "expirado")
      return c.json({ erro: "Link expirado ou inválido." }, 404);
    const kind = c.req.param("kind");
    const path =
      kind === "foto"
        ? job.foto_path
        : kind === "poster"
          ? (job.poster_path ?? job.foto_path)
          : kind === "movimento"
            ? job.movimento_path
            : kind === "resultado"
              ? job.resultado_path
              : null;
    return servirArquivo(c, path, c.req.query("baixar") === "1");
  });

  app.post("/api/webhooks/fal", async (c) => {
    const corpo = new Uint8Array(await c.req.arrayBuffer());
    const chaves = await (
      deps.buscarChaves ?? (() => buscarJwks(fetchFn))
    )().catch(() => []);
    const valido = verificarAssinaturaWebhook(
      {
        requestId: c.req.header("x-fal-webhook-request-id"),
        userId: c.req.header("x-fal-webhook-user-id"),
        timestamp: c.req.header("x-fal-webhook-timestamp"),
        signature: c.req.header("x-fal-webhook-signature"),
      },
      corpo,
      chaves,
    );
    if (!valido) return c.json({ erro: "Assinatura inválida." }, 401);
    const payload = JSON.parse(new TextDecoder().decode(corpo)) as {
      request_id: string;
      status: string;
      payload?: { video?: { url?: string } };
      error?: string;
    };
    const job = db
      .prepare("SELECT * FROM jobs WHERE request_id = ?")
      .get(payload.request_id) as unknown as Job | undefined;
    if (!job) return c.json({ ok: true, ignorado: true });
    if (["pronto", "erro", "cancelado", "expirado"].includes(job.status)) {
      return c.json({ ok: true, duplicado: true });
    }
    if (payload.status === "OK" && payload.payload?.video?.url) {
      await concluirComVideo(job, payload.payload.video.url);
    } else {
      falharJob(job, payload.error ?? "Provedor devolveu erro.");
    }
    return c.json({ ok: true });
  });

  const checkoutSchema = z.object({
    plano: z.string(),
    metodo: z.enum(["pix", "cartao", "boleto"]),
    parcelas: z.number().int().min(1).max(12).default(1),
    parcial: z.boolean().default(false),
  });

  app.post("/api/creditos/checkout", async (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const parsed = checkoutSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ erro: "Checkout inválido." }, 400);
    const plano = PLANOS.find((p) => p.id === parsed.data.plano);
    if (!plano) return c.json({ erro: "Plano inválido." }, 400);
    const erro = validarPagamento(plano, parsed.data);
    if (erro) return c.json({ erro }, 400);
    const valores = valoresPagamento(plano, parsed.data);
    const id = novoId("ord");
    const recibo = `KD-${id.slice(4, 10).toUpperCase()}`;
    const criado = agora();
    db.prepare(
      `INSERT INTO orders (id, user_id, plano, creditos, total_centavos,
        pago_centavos, metodo, parcelas, status, recibo, vence_em, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      plano.id,
      plano.creditos,
      valores.total,
      valores.agora,
      parsed.data.metodo,
      parsed.data.parcelas,
      valores.restante > 0 ? "parcial" : "pago",
      recibo,
      valores.restante > 0 ? somarDias(criado, 7) : null,
      criado,
    );
    moverCreditos(user.id, plano.creditos, `plano-${plano.id}`, id);
    const order = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(id) as unknown as Order;
    const atualizado = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(user.id) as unknown as User;
    return c.json(
      {
        pedido: pedidoPublico(order),
        creditos: atualizado.creditos,
        demo: true,
      },
      201,
    );
  });

  app.post("/api/creditos/pedidos/:id/quitar", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const order = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(c.req.param("id")) as unknown as Order | undefined;
    if (!order || order.user_id !== user.id)
      return c.json({ erro: "Pedido não encontrado." }, 404);
    if (order.status !== "parcial")
      return c.json({ erro: "Pedido sem restante em aberto." }, 409);
    db.prepare(
      "UPDATE orders SET pago_centavos = total_centavos, status = 'pago', vence_em = NULL WHERE id = ?",
    ).run(order.id);
    const atualizado = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(order.id) as unknown as Order;
    return c.json({ pedido: pedidoPublico(atualizado), demo: true });
  });

  function pedidoPublico(o: Order) {
    const plano = PLANOS.find((p) => p.id === o.plano);
    return {
      id: o.id,
      plano: o.plano,
      planoNome: plano?.nome ?? o.plano,
      creditos: o.creditos,
      totalCentavos: o.total_centavos,
      pagoCentavos: o.pago_centavos,
      restanteCentavos: o.total_centavos - o.pago_centavos,
      metodo: o.metodo,
      parcelas: o.parcelas,
      status: o.status,
      recibo: o.recibo,
      venceEm: o.vence_em,
      criadoEm: o.criado_em,
    };
  }

  app.get("/api/creditos", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "Sessão expirada." }, 401);
    const pedidos = db
      .prepare(
        "SELECT * FROM orders WHERE user_id = ? ORDER BY criado_em DESC LIMIT 50",
      )
      .all(user.id) as unknown as Order[];
    const extrato = db
      .prepare(
        "SELECT delta, motivo, ref, criado_em FROM credit_ledger WHERE user_id = ? ORDER BY criado_em DESC LIMIT 50",
      )
      .all(user.id);
    return c.json({
      creditos: user.creditos,
      pedidos: pedidos.map(pedidoPublico),
      extrato,
    });
  });

  async function seedDemo() {
    const existe = db
      .prepare("SELECT id FROM users WHERE email = 'demo@kadra.app'")
      .get();
    if (existe) return;
    const id = novoId("usr");
    db.prepare(
      "INSERT INTO users (id, nome, email, senha_hash, creditos, criado_em) VALUES (?, ?, ?, ?, 0, ?)",
    ).run(id, "Conta demo", "demo@kadra.app", hashSenha("kadra1234"), agora());
    moverCreditos(id, 24, "boas-vindas");
    const exemplos = [
      {
        prompt: "Retrato ganha respiro, luz da janela varre o rosto",
        corA: "0x1D3557",
        corB: "0xE63946",
        rotulo: "RETRATO",
        modelo: "kling-2.6-pro",
        movimento: "aproximar",
      },
      {
        prompt: "Tênis gira sobre fundo limpo, sombra macia",
        corA: "0x0B3D2E",
        corB: "0xF4D35E",
        rotulo: "PRODUTO",
        modelo: "minimax-hailuo",
        movimento: "orbitar",
      },
      {
        prompt: "Rua ao entardecer, câmera desliza entre letreiros",
        corA: "0x2B2D42",
        corB: "0xEF8354",
        rotulo: "CIDADE",
        modelo: "luma-ray2",
        movimento: "panoramica",
      },
    ];
    for (const ex of exemplos) {
      const jobId = novoId("job");
      const dir = join(cfg.dataDir, "arquivos", jobId);
      mkdirSync(dir, { recursive: true });
      const poster = join(dir, "poster.jpg");
      const foto = join(dir, "foto.jpg");
      const resultado = join(dir, "resultado.mp4");
      try {
        await gerarPosterSeed(poster, ex.corA, ex.corB, ex.rotulo);
        writeFileSync(foto, readFileSync(poster));
        await gerarVideoSeed(poster, resultado, 4);
      } catch {
        continue;
      }
      const criado = agora();
      db.prepare(
        `INSERT INTO jobs (id, user_id, prompt, modelo, formato, duracao, movimento,
          status, progresso, provedor, request_id, custo, erro, foto_path,
          movimento_path, resultado_path, poster_path, share_token, tentativas,
          criado_em, atualizado_em, expira_em)
         VALUES (?, ?, ?, ?, '9:16', 5, ?, 'pronto', 100, 'simulador', NULL, 4, NULL, ?, NULL, ?, ?, ?, 1, ?, ?, ?)`,
      ).run(
        jobId,
        id,
        ex.prompt,
        ex.modelo,
        ex.movimento,
        foto,
        resultado,
        poster,
        novoToken(),
        criado,
        criado,
        somarDias(criado, cfg.retentionDays),
      );
    }
  }

  return {
    app,
    db,
    tick,
    expurgarExpirados,
    seedDemo,
    parar: () => clearInterval(timer),
  };
}
