export type JobStatus =
  "na_fila" | "processando" | "pronto" | "erro" | "cancelado" | "expirado";

export interface Modelo {
  id: string;
  nome: string;
  endpoint: string;
  tier: "padrao" | "pro";
  aceitaVideoReferencia: boolean;
  descricao: string;
}

export const MODELOS: Modelo[] = [
  {
    id: "kling-2.6-pro",
    nome: "Kling 2.6 Pro",
    endpoint: "fal-ai/kling-video/v2.6/pro/image-to-video",
    tier: "pro",
    aceitaVideoReferencia: false,
    descricao: "Movimento cinematográfico a partir da foto.",
  },
  {
    id: "luma-ray2",
    nome: "Luma Ray 2",
    endpoint: "fal-ai/luma-dream-machine/ray-2/image-to-video",
    tier: "padrao",
    aceitaVideoReferencia: false,
    descricao: "Loop suave e cena criativa.",
  },
  {
    id: "minimax-hailuo",
    nome: "MiniMax Hailuo",
    endpoint: "fal-ai/minimax-video/image-to-video",
    tier: "padrao",
    aceitaVideoReferencia: true,
    descricao: "Estável para produto e retrato.",
  },
];

export const FORMATOS = ["9:16", "16:9", "1:1"] as const;
export const DURACOES = [5, 10] as const;
export const MOVIMENTOS = [
  "aproximar",
  "afastar",
  "panoramica",
  "orbitar",
  "fixo",
] as const;

export type Formato = (typeof FORMATOS)[number];
export type Movimento = (typeof MOVIMENTOS)[number];

export function custoCreditos(modeloId: string, duracao: number): number {
  const modelo = MODELOS.find((m) => m.id === modeloId) ?? MODELOS[0];
  const base = duracao === 10 ? 7 : 4;
  return modelo.tier === "pro" ? Math.ceil(base * 1.5) : base;
}

export interface Plano {
  id: string;
  nome: string;
  creditos: number;
  precoCentavos: number;
  periodo: string;
  destaque: boolean;
}

export const PLANOS: Plano[] = [
  {
    id: "avulso",
    nome: "Avulso",
    creditos: 10,
    precoCentavos: 1990,
    periodo: "pacote único",
    destaque: false,
  },
  {
    id: "criador",
    nome: "Criador",
    creditos: 60,
    precoCentavos: 7990,
    periodo: "por mês",
    destaque: true,
  },
  {
    id: "estudio",
    nome: "Estúdio",
    creditos: 200,
    precoCentavos: 21990,
    periodo: "por mês",
    destaque: false,
  },
];

export type MetodoPagamento = "pix" | "cartao" | "boleto";

export interface OpcoesPagamento {
  metodo: MetodoPagamento;
  parcelas: number;
  parcial: boolean;
}

export function validarPagamento(
  plano: Plano,
  op: OpcoesPagamento,
): string | null {
  if (op.parcelas < 1 || op.parcelas > 12) return "Parcelas entre 1 e 12.";
  if (op.metodo !== "cartao" && op.parcelas > 1)
    return "Parcelamento só no cartão. Pix e boleto aceitam pagamento parcial.";
  if (op.parcelas > 1 && plano.precoCentavos / op.parcelas < 500)
    return "Parcela mínima de R$ 5,00.";
  return null;
}

export function valoresPagamento(plano: Plano, op: OpcoesPagamento) {
  const total = plano.precoCentavos;
  const agora = op.parcial ? Math.ceil(total / 2) : total;
  const restante = total - agora;
  const parcela = Math.ceil(agora / op.parcelas);
  return { total, agora, restante, parcela, parcelas: op.parcelas };
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export const LIMITE_FOTO_BYTES = 10 * 1024 * 1024;
export const LIMITE_VIDEO_BYTES = 30 * 1024 * 1024;
export const LIMITE_VIDEO_SEGUNDOS = 15;

export function tipoFoto(bytes: Uint8Array): "jpg" | "png" | "webp" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "png";
  if (
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "webp";
  return null;
}

export function tipoVideo(bytes: Uint8Array): "mp4" | "webm" | "mov" | null {
  if (
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(4, 8)) === "ftyp"
  ) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    return brand.startsWith("qt") ? "mov" : "mp4";
  }
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  )
    return "webm";
  return null;
}

/** Duração de MP4/MOV lendo o átomo mvhd. Retorna null se não encontrar. */
export function duracaoMp4(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i + 8 < bytes.length; i++) {
    if (String.fromCharCode(...bytes.slice(i + 4, i + 8)) !== "mvhd") continue;
    const version = bytes[i + 8];
    try {
      if (version === 1) {
        const timescale = view.getUint32(i + 8 + 20);
        const duration = Number(view.getBigUint64(i + 8 + 24));
        if (timescale > 0) return duration / timescale;
      } else {
        const timescale = view.getUint32(i + 8 + 12);
        const duration = view.getUint32(i + 8 + 16);
        if (timescale > 0) return duration / timescale;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function rotuloStatus(status: JobStatus): string {
  return {
    na_fila: "Na fila",
    processando: "Processando",
    pronto: "Pronto",
    erro: "Erro",
    cancelado: "Cancelado",
    expirado: "Expirado",
  }[status];
}
