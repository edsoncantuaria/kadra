import { api, estado, substituirJob, type Job } from "./state";

export interface DadosJob {
  prompt: string;
  modelo: string;
  formato: string;
  duracao: string;
  movimento: string;
}
interface Guardado {
  nome: string;
  tipo: string;
  dados: string;
}
interface Item {
  dados: DadosJob;
  duracaoVideo: number;
  foto: Guardado;
  video: Guardado | null;
}

const CHAVE = "kadra-offline";
const ler = () => JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as Item[];

export const pendentesOffline = () => ler().length;

export async function enviarJob(
  dados: DadosJob,
  foto: File,
  video: File | null,
  duracaoVideo: number,
) {
  const form = new FormData();
  for (const [k, v] of Object.entries(dados)) form.set(k, v);
  form.set("foto", foto);
  if (video) {
    form.set("movimentoVideo", video);
    form.set("movimentoDuracao", String(duracaoVideo));
  }
  const { job } = await api<{ job: Job }>("/api/jobs", {
    method: "POST",
    body: form,
  });
  substituirJob(job);
  if (estado.usuario) estado.usuario.creditos -= job.custo;
  return job;
}

function guardar(file: File): Promise<Guardado> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () =>
      resolve({
        nome: file.name,
        tipo: file.type,
        dados: String(leitor.result),
      });
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(file);
  });
}

export async function guardarOffline(
  dados: DadosJob,
  foto: File,
  video: File | null,
  duracaoVideo: number,
) {
  const item: Item = {
    dados,
    duracaoVideo,
    foto: await guardar(foto),
    video: video ? await guardar(video) : null,
  };
  localStorage.setItem(CHAVE, JSON.stringify([...ler(), item]));
}

const restaurar = async (g: Guardado) =>
  new File([await (await fetch(g.dados)).blob()], g.nome, { type: g.tipo });

/** Envia o que ficou no aparelho; devolve quantos saíram. */
export async function sincronizarOffline(): Promise<number> {
  const fila = ler();
  if (!fila.length || !estado.usuario) return 0;
  const restantes: Item[] = [];
  for (const item of fila) {
    try {
      await enviarJob(
        item.dados,
        await restaurar(item.foto),
        item.video ? await restaurar(item.video) : null,
        item.duracaoVideo,
      );
    } catch {
      restantes.push(item);
    }
  }
  localStorage.setItem(CHAVE, JSON.stringify(restantes));
  return fila.length - restantes.length;
}
