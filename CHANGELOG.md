# Changelog

## Não lançado

- Faixa de filme e tira de autenticação usam fotos reais do Unsplash no lugar
  dos desenhos em SVG, com crédito no rodapé da landing.

## 1.1.0 — 2026-12-30

- Identidade nova: cinema obsidian + electric acid-lime, raios 3–4px, faixa de
  filme interativa na landing; interface em EN, pt-BR e es.
- Navegação do estúdio só com Create, Queue e Library; Credits & Billing e Sign
  out no menu da conta.
- Link de compartilhamento verificável (hash, até 24h, código do clipe e
  confirmação). Links antigos `#/v/…` deixam de funcionar.
- Exclusão automática passa de 7 dias para 24h por padrão.
- Selo de simulador e credenciais preenchidas removidos da interface.
- Correções: formulário de criação não é mais apagado por eventos da fila; o
  service worker deixou de tentar cachear o stream de status.

## 1.0.0 — 2026-12-14

- PWA instalável offline-first: foto + vídeo de movimento (até 15s) → fila → cena 9:16.
- Provedor fal.ai por fila (`queue.fal.run`) com webhook Ed25519 verificado via JWKS,
  polling de reserva, retentativa de envio, cancelamento e estorno de créditos.
- Modo teste sem chave: simulador local monta MP4 real a partir da foto (ffmpeg),
  com selo SIMULADOR queimado no quadro e rótulo em toda a interface.
- Status ao vivo por SSE, biblioteca com player/download/compartilhamento por link,
  auto-exclusão de arquivos após 7 dias e limite diário de gerações.
- Créditos e planos demo com pagamento completo: Pix, boleto, cartão 1–12x,
  metade agora e restante em 7 dias, quitar restante e recibo.
