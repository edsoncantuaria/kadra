/* Fotos reais (Unsplash) em web/public/fotos; o movimento de câmera é aplicado na própria foto. */
const FOTOS = ["montanha", "garrafa", "predios", "retrato", "barco", "planta"];

export function quadro(i: number): string {
  const foto = FOTOS[i % FOTOS.length];
  return `<div class="quadro"><img src="/fotos/${foto}.jpg" alt="" width="720" height="1280" /><span>${String(i + 1).padStart(2, "0")}</span></div>`;
}
