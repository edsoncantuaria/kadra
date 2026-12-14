# Changelog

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
