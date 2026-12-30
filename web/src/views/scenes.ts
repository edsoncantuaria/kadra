/* Quadros originais em duas camadas (fundo/frente) para o movimento de câmera. */
const CENAS: Array<[string, string, string]> = [
  [
    "#16202c",
    '<circle cx="62" cy="48" r="22" fill="#A3E635"/><path d="M0 108 30 70l22 26 16-18 22 30v52H0z" fill="#2b3b4f"/>',
    '<path d="M0 130 36 98l30 34 24-18v46H0z" fill="#0c1118"/>',
  ],
  [
    "#22202e",
    '<rect x="0" y="104" width="90" height="56" fill="#34304a"/><ellipse cx="45" cy="128" rx="30" ry="6" fill="#14121d"/>',
    '<path d="M36 58h18v10l6 12v46H30V80l6-12z" fill="#e8e4f2"/><rect x="30" y="92" width="30" height="18" fill="#A3E635"/>',
  ],
  [
    "#101a22",
    '<path d="M4 160V62h20v98M30 160V38h24v122M60 160V76h26v84" fill="#233545"/><path d="M36 50h4v5h-4zM45 62h4v5h-4zM10 74h4v5h-4zM68 90h4v5h-4z" fill="#f3f5f8"/>',
    '<path d="M0 138h90v22H0z" fill="#070b0f"/><rect x="12" y="112" width="3" height="30" fill="#070b0f"/><rect x="6" y="106" width="15" height="8" fill="#A3E635"/>',
  ],
  [
    "#2a1d1a",
    '<circle cx="45" cy="66" r="34" fill="#4b312a"/>',
    '<circle cx="45" cy="66" r="19" fill="#e9b996"/><path d="M14 160c2-44 14-62 31-62s29 18 31 62z" fill="#161012"/><path d="M26 62c0-16 8-24 20-24s19 9 18 24c-10 0-22-4-28-12-2 6-5 10-10 12z" fill="#161012"/>',
  ],
  [
    "#0f2430",
    '<circle cx="28" cy="40" r="12" fill="#f3f5f8"/><path d="M0 82h90v78H0z" fill="#16465a"/>',
    '<path d="M0 112q22-14 45 0t45 0v48H0z" fill="#0a1b24"/><path d="M52 98 66 64v34zM46 102h32l-6 8H52z" fill="#A3E635"/>',
  ],
  [
    "#1c2417",
    '<path d="M0 92h90v68H0z" fill="#31421f"/><circle cx="66" cy="44" r="16" fill="#e8edd9"/>',
    '<path d="M44 160V92M44 116C28 114 20 102 20 90c14 0 24 10 24 26M44 104c2-18 12-28 26-28 0 14-10 28-26 28" stroke="#A3E635" stroke-width="4" fill="none"/>',
  ],
];

export function quadro(i: number): string {
  const [fundo, atras, frente] = CENAS[i % CENAS.length];
  const camada = (classe: string, conteudo: string) =>
    `<svg class="${classe}" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">${conteudo}</svg>`;
  return `<div class="quadro" style="background:${fundo}">${camada("fundo", atras)}${camada("frente", frente)}<span>${String(i + 1).padStart(2, "0")}</span></div>`;
}
