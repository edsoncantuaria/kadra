import type { Context, Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { hashToken, novoToken } from "./auth.js";
import { agora, somarDias, type Job, type User } from "./db.js";

const EMISSOR = "Kadra Studio";
const VALIDADE_DIAS = 1;

interface Deps {
  app: Hono;
  db: DatabaseSync;
  usuarioDaSessao: (c: Context) => User | null;
  servirArquivo: (
    c: Context,
    path: string | null,
    baixar?: boolean,
  ) => Response;
}

type Compartilhado = Job & { link_expira_em: string };

/**
 * Link público verificável: o banco guarda só o hash do token, a validade é de
 * no máximo 24h (nunca além da exclusão do arquivo) e o código curto do clipe
 * deriva do hash, para o destinatário conferir com quem enviou.
 */
export function registrarCompartilhamento({
  app,
  db,
  usuarioDaSessao,
  servirArquivo,
}: Deps) {
  const codigo = (token: string) => hashToken(token).slice(0, 6).toUpperCase();

  function buscar(token: string): Compartilhado | undefined {
    return db
      .prepare(
        `SELECT j.*, s.expira_em AS link_expira_em FROM shares s
         JOIN jobs j ON j.id = s.job_id
         WHERE s.token_hash = ? AND s.expira_em > ? AND j.expira_em > ?
           AND j.status = 'pronto'`,
      )
      .get(hashToken(token), agora(), agora()) as unknown as
      Compartilhado | undefined;
  }

  const invalido = (c: Context) => c.json({ erro: "link_expired" }, 404);

  app.post("/api/jobs/:id/share", (c) => {
    const user = usuarioDaSessao(c);
    if (!user) return c.json({ erro: "session_expired" }, 401);
    const job = db
      .prepare("SELECT * FROM jobs WHERE id = ? AND user_id = ?")
      .get(c.req.param("id"), user.id) as unknown as Job | undefined;
    if (!job) return c.json({ erro: "job_not_found" }, 404);
    if (job.status !== "pronto" || job.expira_em <= agora())
      return c.json({ erro: "not_ready" }, 409);
    const token = novoToken();
    const limite = somarDias(agora(), VALIDADE_DIAS);
    const expiraEm = limite < job.expira_em ? limite : job.expira_em;
    db.prepare("DELETE FROM shares WHERE expira_em <= ?").run(agora());
    db.prepare(
      "INSERT INTO shares (token_hash, job_id, expira_em) VALUES (?, ?, ?)",
    ).run(hashToken(token), job.id, expiraEm);
    return c.json(
      { token, codigo: codigo(token), emissor: EMISSOR, expiraEm },
      201,
    );
  });

  app.get("/api/publico/share/:token", (c) => {
    const token = c.req.param("token");
    const job = buscar(token);
    if (!job) return invalido(c);
    return c.json({
      codigo: codigo(token),
      emissor: EMISSOR,
      expiraEm: job.link_expira_em,
    });
  });

  app.post("/api/publico/share/:token/confirmar", (c) => {
    const job = buscar(c.req.param("token"));
    if (!job) return invalido(c);
    return c.json({
      prompt: job.prompt,
      formato: job.formato,
      duracao: job.duracao,
    });
  });

  app.get("/api/publico/share/:token/video", (c) => {
    const job = buscar(c.req.param("token"));
    if (!job) return invalido(c);
    const res = servirArquivo(
      c,
      job.resultado_path,
      c.req.query("baixar") === "1",
    );
    res.headers.set("Cache-Control", "no-store");
    return res;
  });
}
