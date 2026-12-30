import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export interface User {
  id: string;
  nome: string;
  email: string;
  senha_hash: string;
  creditos: number;
  criado_em: string;
}

export interface Job {
  id: string;
  user_id: string;
  prompt: string;
  modelo: string;
  formato: string;
  duracao: number;
  movimento: string;
  status: string;
  progresso: number;
  provedor: string;
  request_id: string | null;
  custo: number;
  erro: string | null;
  foto_path: string | null;
  movimento_path: string | null;
  resultado_path: string | null;
  poster_path: string | null;
  share_token: string | null;
  tentativas: number;
  criado_em: string;
  atualizado_em: string;
  expira_em: string;
}

export interface Order {
  id: string;
  user_id: string;
  plano: string;
  creditos: number;
  total_centavos: number;
  pago_centavos: number;
  metodo: string;
  parcelas: number;
  status: string;
  recibo: string;
  vence_em: string | null;
  criado_em: string;
  stripe_session_id: string | null;
  /** Valor da primeira cobrança: o total ou a metade no pagamento parcial. */
  inicial_centavos: number | null;
}

export function abrirDb(dataDir: string): DatabaseSync {
  mkdirSync(join(dataDir, "arquivos"), { recursive: true });
  const db = new DatabaseSync(join(dataDir, "kadra.sqlite"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL, creditos INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      expira_em TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      prompt TEXT NOT NULL, modelo TEXT NOT NULL, formato TEXT NOT NULL,
      duracao INTEGER NOT NULL, movimento TEXT NOT NULL,
      status TEXT NOT NULL, progresso INTEGER NOT NULL DEFAULT 0,
      provedor TEXT NOT NULL, request_id TEXT, custo INTEGER NOT NULL,
      erro TEXT, foto_path TEXT, movimento_path TEXT,
      resultado_path TEXT, poster_path TEXT, share_token TEXT,
      tentativas INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL, expira_em TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id, criado_em DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_jobs_request ON jobs(request_id);
    CREATE TABLE IF NOT EXISTS credit_ledger (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, delta INTEGER NOT NULL,
      motivo TEXT NOT NULL, ref TEXT, criado_em TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shares (
      token_hash TEXT PRIMARY KEY, job_id TEXT NOT NULL, expira_em TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      plano TEXT NOT NULL, creditos INTEGER NOT NULL,
      total_centavos INTEGER NOT NULL, pago_centavos INTEGER NOT NULL,
      metodo TEXT NOT NULL, parcelas INTEGER NOT NULL, status TEXT NOT NULL,
      recibo TEXT NOT NULL, vence_em TEXT, criado_em TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stripe_events (
      id TEXT PRIMARY KEY, criado_em TEXT
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL
    );
  `);
  adicionarColuna(db, "orders", "stripe_session_id", "TEXT");
  adicionarColuna(db, "orders", "inicial_centavos", "INTEGER");
  return db;
}

/** Migração aditiva: bancos já existentes ganham a coluna sem perder dados. */
function adicionarColuna(
  db: DatabaseSync,
  tabela: string,
  coluna: string,
  tipo: string,
) {
  const colunas = db.prepare(`PRAGMA table_info(${tabela})`).all();
  if (!colunas.some((c) => c.name === coluna))
    db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${tipo}`);
}

/** Tudo ou nada: `fn` é síncrona, então nada se intercala na transação. */
export function transacao<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const resultado = fn();
    db.exec("COMMIT");
    return resultado;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function agora(): string {
  return new Date().toISOString();
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString();
}
