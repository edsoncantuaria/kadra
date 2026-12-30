import { resolve } from "node:path";

export interface Config {
  port: number;
  dataDir: string;
  falKey: string;
  falModelPadrao: string;
  publicUrl: string;
  retentionDays: number;
  dailyLimit: number;
  simMs: number;
  pollMs: number;
  seed: boolean;
  sessionSecret: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  paymentProvider: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 4317),
    dataDir: resolve(env.KADRA_DATA_DIR ?? "data"),
    falKey: env.FAL_KEY ?? "",
    falModelPadrao: env.FAL_MODEL ?? "",
    publicUrl: (env.PUBLIC_URL ?? "").replace(/\/$/, ""),
    retentionDays: Number(env.KADRA_RETENTION_DAYS ?? 1),
    dailyLimit: Number(env.KADRA_DAILY_LIMIT ?? 20),
    simMs: Number(env.KADRA_SIM_MS ?? 9000),
    pollMs: Number(env.KADRA_POLL_MS ?? 4000),
    seed: env.KADRA_SEED !== "0",
    sessionSecret: env.SESSION_SECRET ?? "kadra-dev-secret-trocar-em-producao",
    stripeSecretKey: (env.STRIPE_SECRET_KEY ?? "").trim(),
    stripeWebhookSecret: (env.STRIPE_WEBHOOK_SECRET ?? "").trim(),
    paymentProvider: (env.PAYMENT_PROVIDER ?? "").trim(),
    smtpHost: (env.SMTP_HOST ?? "").trim(),
    smtpPort: Number(env.SMTP_PORT ?? 587),
    smtpUser: env.SMTP_USER ?? "",
    smtpPass: env.SMTP_PASS ?? "",
    smtpFrom: (env.SMTP_FROM ?? "").trim(),
  };
}

export function modoTeste(cfg: Config): boolean {
  return cfg.falKey.trim() === "";
}

export function stripeModoTeste(cfg: Config): boolean {
  return cfg.stripeSecretKey.startsWith("sk_test_");
}

export function stripeConfigurado(cfg: Config): boolean {
  return (
    cfg.stripeSecretKey !== "" &&
    cfg.stripeWebhookSecret !== "" &&
    ["", "stripe"].includes(cfg.paymentProvider)
  );
}
