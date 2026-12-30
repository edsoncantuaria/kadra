import type { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { hashSenha, hashToken, novoToken } from "./auth.js";
import type { Config } from "./config.js";
import { agora, transacao, type User } from "./db.js";
import type { EnviarEmail } from "./mail.js";
import { limitePorIp } from "./ratelimit.js";

const VALIDADE_MS = 60 * 60 * 1000;
const JANELA_MS = 15 * 60 * 1000;

const MENSAGENS = {
  en: [
    "Reset your Kadra password",
    "Use this link to set a new password. It works once and expires in 60 minutes.",
    "If you did not ask for it, ignore this email.",
  ],
  pt: [
    "Redefina sua senha da Kadra",
    "Use este link para criar uma nova senha. Ele funciona uma vez e expira em 60 minutos.",
    "Se o pedido não foi seu, ignore este e-mail.",
  ],
  es: [
    "Restablece tu contraseña de Kadra",
    "Usa este enlace para crear una contraseña nueva. Funciona una vez y caduca en 60 minutos.",
    "Si no lo pediste, ignora este correo.",
  ],
};

const pedidoSchema = z.object({
  email: z.string().trim().email().max(120),
  idioma: z.enum(["en", "pt", "es"]).catch("en"),
});

const redefinirSchema = z.object({
  token: z.string().min(1).max(200),
  senha: z.string().min(8).max(120),
});

interface Deps {
  app: Hono;
  db: DatabaseSync;
  cfg: Config;
  enviarEmail: EnviarEmail | null;
}

export function registrarRecuperacao({ app, db, cfg, enviarEmail }: Deps) {
  const limitePedido = limitePorIp(5, JANELA_MS);
  const limiteTroca = limitePorIp(10, JANELA_MS);

  function enviarLink(user: User, idioma: keyof typeof MENSAGENS) {
    // O link sai só de PUBLIC_URL: o cabeçalho Host é controlado por quem pede.
    if (!enviarEmail || !cfg.publicUrl) {
      console.warn("password reset: SMTP or PUBLIC_URL not configured");
      return;
    }
    const token = novoToken();
    transacao(db, () => {
      db.prepare(
        "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
      ).run(user.id);
      db.prepare(
        "INSERT INTO password_resets (token_hash, user_id, expires_at, used, criado_em) VALUES (?, ?, ?, 0, ?)",
      ).run(
        hashToken(token),
        user.id,
        new Date(Date.now() + VALIDADE_MS).toISOString(),
        agora(),
      );
    });
    const [assunto, instrucao, aviso] = MENSAGENS[idioma];
    // Sem await: o tempo de resposta não pode revelar se a conta existe.
    void enviarEmail({
      to: user.email,
      subject: assunto,
      text: `${instrucao}\n\n${cfg.publicUrl}/#/reset?token=${token}\n\n${aviso}`,
    }).catch((err: { code?: string }) => {
      // A mensagem do erro pode trazer o destinatário; só o código vai ao log.
      console.error("password reset email failed:", err.code ?? "unknown");
    });
  }

  app.post("/api/auth/esqueci", async (c) => {
    if (!limitePedido(c)) return c.json({ erro: "rate_limited" }, 429);
    const parsed = pedidoSchema.safeParse(await c.req.json().catch(() => null));
    if (parsed.success) {
      const user = db
        .prepare("SELECT * FROM users WHERE email = ?")
        .get(parsed.data.email.toLowerCase()) as unknown as User | undefined;
      if (user) enviarLink(user, parsed.data.idioma);
    }
    return c.json({ ok: true });
  });

  app.post("/api/auth/redefinir", async (c) => {
    if (!limiteTroca(c)) return c.json({ erro: "rate_limited" }, 429);
    const parsed = redefinirSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ erro: "invalid_password" }, 400);
    const { token, senha } = parsed.data;
    const trocou = transacao(db, () => {
      const pedido = db
        .prepare(
          "SELECT user_id FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at > ?",
        )
        .get(hashToken(token), agora()) as { user_id: string } | undefined;
      if (!pedido) return false;
      db.prepare("UPDATE users SET senha_hash = ? WHERE id = ?").run(
        hashSenha(senha),
        pedido.user_id,
      );
      db.prepare("UPDATE password_resets SET used = 1 WHERE user_id = ?").run(
        pedido.user_id,
      );
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(pedido.user_id);
      return true;
    });
    if (!trocou) return c.json({ erro: "reset_invalid" }, 400);
    return c.json({ ok: true });
  });
}
