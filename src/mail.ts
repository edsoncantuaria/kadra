import { createTransport } from "nodemailer";
import type { Config } from "./config.js";

export interface Email {
  to: string;
  subject: string;
  text: string;
}
export type EnviarEmail = (email: Email) => Promise<unknown>;

/** Devolve null quando não há SMTP configurado. */
export function criarEnviador(cfg: Config): EnviarEmail | null {
  if (!cfg.smtpHost || !cfg.smtpFrom) return null;
  const transporte = createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpPort === 465,
    // Com credenciais, nunca seguir em texto puro.
    requireTLS: Boolean(cfg.smtpUser),
    auth: cfg.smtpUser ? { user: cfg.smtpUser, pass: cfg.smtpPass } : undefined,
  });
  return (email) => transporte.sendMail({ from: cfg.smtpFrom, ...email });
}
