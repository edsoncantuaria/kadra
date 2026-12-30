# Kadra — identidade

**Conceito:** estúdio de vídeo à noite. O campo é cinema obsidian, o produto é a
faixa de filme em largura total e o acid-lime marca o que age ou está
renderizando. Nome cunhado a partir de "quadro": **Kadra**.

## Tokens

| Papel | Valor |
|---|---|
| Campo | `#0C0E11` |
| Superfície / recuo | `#14171C` / `#1B1F27` |
| Hairline | `#282E3A` (1px) |
| Tinta / secundária | `#F3F5F8` / `#98A2B3` |
| Acid-lime (ação, renderizando) | `#A3E635`, texto sobre ele `#0C0E11` |
| Lima clara / fundo | `#BEF264` / `#1D2912` |
| Pronto / erro (sempre com texto) | `#22C55E` / `#EF4444` |
| Tipografia | Gabarito Variable; Martian Mono tabular em timecode, fila e créditos |
| Forma | raio 3–4px, sem pílula, ícones de traço 1.6, monograma de enquadramento |
| Animação-assinatura | preset de câmera move os quadros e avança a fila; só `transform`/`opacity`, estático em `prefers-reduced-motion` |

## Composição

- Landing: topbar sticky, hero compacto, faixa de filme interativa full-bleed,
  três especificações em hairlines e CTA final.
- Estúdio: trilho compacto (Create, Queue, Library) e menu da conta; no celular,
  barra inferior com filete lima de 2px.

O fingerprint nas 6 dimensões está em `projeto.json`.
