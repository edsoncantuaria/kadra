# Kadra — arquitetura

Um processo Node serve API e PWA. Sem fila externa: o estado mora no SQLite
e um worker em processo avança os jobs; reiniciar o servidor retoma de onde
parou porque status, `request_id` e arquivos estão persistidos.

```
PWA (web/) ──HTTPS──> Hono (src/app.ts) ──> SQLite (users, sessions, jobs,
                          │                  credit_ledger, shares, orders)
                          ├──> data/arquivos/<job>/ foto, movimento,
                          │    resultado.mp4, poster.jpg
                          ├──> simulador ffmpeg (sem FAL_KEY)
                          └──> fal.ai queue (com FAL_KEY)
                                 submit → webhook assinado / polling
```

## Decisões

- **Provedor atrás de uma fronteira**: `src/fal.ts` concentra submit, status,
  resultado, cancelamento e verificação de webhook. O resto do sistema só
  conhece estados próprios (`na_fila`, `processando`, `pronto`, `erro`,
  `cancelado`, `expirado`).
- **Simulador local**: sem chave, o worker renderiza MP4 real da foto com
  ffmpeg; nenhum provedor pago é chamado.
- **Webhook + polling**: o webhook é o caminho rápido; o polling de reserva
  cobre entrega perdida. Os dois convergem para a mesma conclusão idempotente.
- **Créditos como ledger**: toda movimentação grava linha em
  `credit_ledger`; estorno é idempotente por referência do job.
- **Arquivos com prazo**: cada job tem `expira_em`; o worker apaga a pasta e
  marca `expirado`. O prazo padrão é 24h e o link público morre junto.
- **Upload validado no servidor**: tipo por magic bytes, tamanho e duração
  do vídeo de referência (átomo `mvhd` em MP4/MOV; declarado e conferido no
  cliente para WebM).
- **Link verificável** (`src/share.ts`): guarda só o hash do token, vale até
  24h e expõe apenas o resultado. O token do job serve só para o provedor baixar
  foto e referência.
- **Erros como código**: a API devolve códigos estáveis e a interface traduz
  (EN, pt-BR, es).
- **SSE para status ao vivo**, com reconexão e fallback natural ao recarregar
  a lista. Criação offline fica no aparelho e sincroniza ao reconectar.

## Limites conhecidos

- Não há gateway de pagamento: o checkout registra pedido e libera créditos
  sem cobrar. Antes de vender, trocar por confirmação do provedor.
- O catálogo de modelos aponta para endpoints image-to-video do fal.ai;
  parâmetros específicos de cada modelo ficam em `montarInputFal`.
- Escala horizontal pede fila externa e storage de objetos; o desenho atual
  prioriza um servidor só, simples de operar e de auditar.
