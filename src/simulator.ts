import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function dimensoes(formato: string): { w: number; h: number } {
  if (formato === "16:9") return { w: 1280, h: 720 };
  if (formato === "1:1") return { w: 960, h: 960 };
  return { w: 720, h: 1280 };
}

function filtroZoom(
  movimento: string,
  frames: number,
  w: number,
  h: number,
): string {
  const zoom =
    movimento === "afastar"
      ? `zoompan=z='max(1.18-0.18*on/${frames},1)':d=${frames}`
      : movimento === "fixo"
        ? `zoompan=z='1.04':d=${frames}`
        : `zoompan=z='min(1+0.18*on/${frames},1.18)':d=${frames}`;
  const x =
    movimento === "panoramica"
      ? `:x='(iw-iw/zoom)*on/${frames}'`
      : movimento === "orbitar"
        ? `:x='(iw-iw/zoom)/2+(iw/zoom)*0.06*sin(on/${frames}*6.28)'`
        : `:x='iw/2-(iw/zoom/2)'`;
  return `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},${zoom}${x}:y='ih/2-(ih/zoom/2)':s=${w}x${h}:fps=24`;
}

export interface RenderInput {
  fotoPath: string;
  movimentoPath?: string | null;
  formato: string;
  duracao: number;
  movimento: string;
  saidaPath: string;
  posterPath: string;
}

/**
 * Simulador honesto: monta um MP4 real a partir da foto enviada (movimento de
 * câmera) ou do vídeo de referência, com selo SIMULADOR queimado no quadro.
 * Não chama nenhum provedor pago.
 */
export async function renderizarSimulado(input: RenderInput): Promise<void> {
  const { w, h } = dimensoes(input.formato);
  const frames = input.duracao * 24;
  const selo =
    "drawbox=x=0:y=ih-54:w=iw:h=54:color=black@0.55:t=fill," +
    "drawtext=text='SIMULADOR - MODO TESTE':fontcolor=white:fontsize=26:x=24:y=h-40";
  const args: string[] = ["-y"];
  if (input.movimentoPath) {
    args.push(
      "-stream_loop",
      "-1",
      "-i",
      input.movimentoPath,
      "-vf",
      `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=24,${selo}`,
      "-t",
      String(input.duracao),
      "-an",
    );
  } else {
    args.push(
      "-i",
      input.fotoPath,
      "-vf",
      `${filtroZoom(input.movimento, frames, w, h)},${selo}`,
      "-frames:v",
      String(frames),
      "-an",
    );
  }
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    input.saidaPath,
  );
  await execFileAsync("ffmpeg", args, { timeout: 120000 });
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      input.saidaPath,
      "-frames:v",
      "1",
      "-q:v",
      "3",
      input.posterPath,
    ],
    { timeout: 60000 },
  );
}

export async function gerarPosterSeed(
  destino: string,
  corA: string,
  corB: string,
  rotulo: string,
): Promise<void> {
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `gradients=s=720x1280:c0=${corA}:c1=${corB}:x0=0:y0=0:x1=720:y1=1280:d=1`,
      "-vf",
      `drawtext=text='${rotulo}':fontcolor=white@0.9:fontsize=44:x=(w-text_w)/2:y=h-180`,
      "-frames:v",
      "1",
      "-q:v",
      "3",
      destino,
    ],
    { timeout: 60000 },
  );
}

export async function gerarVideoSeed(
  poster: string,
  destino: string,
  duracao = 4,
): Promise<void> {
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      poster,
      "-vf",
      `scale=1440:2560,zoompan=z='min(1+0.15*on/${duracao * 24},1.15)':d=${duracao * 24}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=720x1280:fps=24,` +
        "drawbox=x=0:y=ih-54:w=iw:h=54:color=black@0.55:t=fill," +
        "drawtext=text='SIMULADOR - MODO TESTE':fontcolor=white:fontsize=26:x=24:y=h-40",
      "-frames:v",
      String(duracao * 24),
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      destino,
    ],
    { timeout: 120000 },
  );
}
