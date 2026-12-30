import { erroTexto, locale } from "./i18n";

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  creditos: number;
}
export interface ModeloCfg {
  id: string;
  nome: string;
  custo5: number;
  custo10: number;
}
export interface Plano {
  id: string;
  creditos: number;
  precoCentavos: number;
}
export interface Config {
  retencaoDias: number;
  limiteDiario: number;
  modelos: ModeloCfg[];
  planos: Plano[];
  pagamentoDisponivel: boolean;
  stripeModoTeste: boolean;
}
export interface Job {
  id: string;
  prompt: string;
  modelo: string;
  formato: string;
  duracao: number;
  movimento: string;
  status: string;
  progresso: number;
  custo: number;
  erro: string | null;
  temFoto: boolean;
  temResultado: boolean;
  criadoEm: string;
  expiraEm: string;
}
export interface Pedido {
  id: string;
  plano: string;
  creditos: number;
  totalCentavos: number;
  pagoCentavos: number;
  restanteCentavos: number;
  metodo: string;
  parcelas: number;
  status: "pendente" | "parcial" | "pago" | "falhou" | "expirado";
  recibo: string;
  venceEm: string | null;
}

export const SALDO_BAIXO = 6;

export const estado = {
  cfg: null as Config | null,
  usuario: null as Usuario | null,
  jobs: [] as Job[],
  /** Cena a abrir ao chegar na Biblioteca. */
  abrirCena: null as string | null,
  /** A tela atual repinta só o que depende dos jobs, sem perder formulário. */
  aoAtualizar: () => {},
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers:
      init?.body instanceof FormData
        ? undefined
        : { "Content-Type": "application/json" },
    ...init,
  });
  const json = (await res.json().catch(() => ({}))) as T & { erro?: string };
  if (!res.ok) throw new Error(erroTexto(json.erro ?? ""));
  return json;
}

export const postar = <T>(path: string, corpo: unknown = {}) =>
  api<T>(path, { method: "POST", body: JSON.stringify(corpo) });

export async function carregarJobs() {
  if (!estado.usuario) return;
  const r = await api<{ jobs: Job[]; creditos: number }>("/api/jobs");
  estado.jobs = r.jobs;
  estado.usuario.creditos = r.creditos;
}

export function substituirJob(job: Job) {
  const i = estado.jobs.findIndex((j) => j.id === job.id);
  if (i >= 0) estado.jobs[i] = job;
  else estado.jobs = [job, ...estado.jobs];
}

export const emAndamento = (j: Job) =>
  j.status === "na_fila" || j.status === "processando";

export const horasRetencao = () => (estado.cfg?.retencaoDias ?? 1) * 24;

export const horasRestantes = (iso: string) =>
  Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 3600000));

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString(locale(), {
    style: "currency",
    currency: "BRL",
  });

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
