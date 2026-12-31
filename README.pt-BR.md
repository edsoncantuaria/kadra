# Kadra — foto parada, cena em movimento

[English](README.md) · **[Português](README.pt-BR.md)** · [Español](README.es.md)

PWA de geração de vídeo em fila: uma foto (e, se quiser, um vídeo curto de
movimento de até 15s) entra na fila e volta como cena 9:16 pronta para baixar
e compartilhar. Status ao vivo, biblioteca, créditos e auto-exclusão dos
arquivos após 24 horas.

![Landing da Kadra em 1440px](capturas/landing-1440.png)

| Criar | Biblioteca | Celular |
|---|---|---|
| ![Tela de criar](capturas/criar-1440.png) | ![Biblioteca](capturas/biblioteca-1440.png) | ![Landing no celular](capturas/landing-390.png) |

## Rodando sem chave (padrão, sem custo)

Sem `FAL_KEY`, nenhum provedor pago é chamado: um simulador local monta um MP4
real a partir da foto enviada (movimento de câmera via ffmpeg). O fluxo inteiro
funciona: criar → fila → renderizando → pronto → biblioteca →
baixar/compartilhar, com créditos, cancelamento e estorno.

O primeiro boot cria uma conta local, `studio@kadra.app` / `kadra1234`, com 24
créditos e três cenas de exemplo. Em servidor público, use `KADRA_SEED=0`.

## Ligando o provedor real (fal.ai)

A chave entra **só no servidor**, fora do git:

```bash
cp .env.example .env
# edite .env e preencha:
# FAL_KEY=<chave do fal.ai>
# PUBLIC_URL=https://seu-dominio.example   # HTTPS público, para webhook e download da foto
npm run build
npm start
```

Com `FAL_KEY` presente, o envio vai para a fila do fal.ai
(`https://queue.fal.run/<modelo>`, header `Authorization: Key <FAL_KEY>`),
com `fal_webhook` apontando para `PUBLIC_URL/api/webhooks/fal`. Modelos
configurados: Kling 2.6 Pro, Luma Ray 2 e MiniMax Hailuo (catálogo em
`src/domain.ts`, fácil de trocar o endpoint).

## Como a fila funciona

```mermaid
sequenceDiagram
    participant App as PWA
    participant Kadra as Servidor Kadra
    participant Fal as fal.ai (fila)
    App->>Kadra: foto + vídeo ≤15s + cena (multipart)
    Kadra->>Kadra: valida tipo/tamanho/duração, debita créditos
    Kadra->>Fal: POST queue.fal.run/<modelo>?fal_webhook=...
    Fal-->>Kadra: request_id
    Kadra-->>App: Na fila (SSE)
    Fal->>Kadra: webhook assinado (Ed25519 via JWKS)
    Kadra->>Kadra: baixa o MP4, marca Pronto
    Kadra-->>App: Pronto (SSE) → biblioteca, download, link
    Note over Kadra: sem webhook, polling de reserva consulta o status;<br/>erro/cancelamento estorna créditos;<br/>arquivos somem após 24h
```

- **Webhook verificado**: assinatura Ed25519 sobre
  `request_id \n user_id \n timestamp \n sha256(corpo)`, chaves do JWKS
  oficial (`https://rest.fal.ai/.well-known/jwks.json`), tolerância de ±300s,
  handler idempotente para reentregas.
- **Polling de reserva**: um worker consulta o status de jobs ativos; se o
  webhook não chegar, o resultado é buscado do mesmo jeito.
- **Retentativa**: envio ao provedor tenta 3 vezes; erro final estorna os
  créditos e mostra o motivo.
- **Auto-exclusão**: `expira_em` por job (padrão 1 dia); o worker apaga foto,
  referência e resultado e marca a geração como expirada.
- **Limite de custo**: créditos por geração (5s a partir de 4), limite diário
  configurável e saldo debitado antes do envio.

## Créditos e cobrança

Acessado pelo menu da conta. Pacotes avulsos de 10, 60 e 200 créditos: Pix,
boleto ou cartão em 1–12x (parcela mínima de R$ 5), metade agora e o restante
em 7 dias, histórico e recibo imprimível. Os créditos são vendidos pelo Stripe Checkout e adicionados depois que um webhook assinado confirma o pagamento. Sem `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET`, a compra fica indisponível. No modo de teste, um diálogo explica como simular o pagamento.

![Créditos e cobrança](capturas/creditos-1440.png)

## Links de compartilhamento

Um vídeo pronto ganha link público válido por no máximo 24 horas. Só o hash do
token é guardado; a página mostra emissor, código do clipe e validade, e pede
confirmação antes de exibir o vídeo.

## PWA offline-first

Manifest + service worker: o app instala na tela inicial, a biblioteca em
cache continua visível sem conexão e uma criação feita offline fica guardada
no aparelho e é enviada sozinha ao reconectar.

## Rodando

Requer Node ≥ 22.5 e `ffmpeg` no PATH (usado pelo simulador).

```bash
npm install
npm run build
npm start            # http://localhost:4317
```

Desenvolvimento: `npm run dev` (servidor com watch + Vite com proxy).

## Verificação

```bash
npm run check        # typecheck + lint + formato
npm test             # vitest: domínio, cliente fal.ai, webhook, API completa
npm run build && npm run test:e2e   # playwright: ciclo completo, axe, PWA
npm run screenshots  # capturas 1440/390 em capturas/
```

## Estrutura

```
src/        servidor Hono + SQLite (node:sqlite): auth, jobs, fila, webhook,
            créditos/pagamento, simulador ffmpeg, cliente fal.ai
web/        PWA em TypeScript (sem framework): landing, criar, fila,
            biblioteca, créditos, página pública de compartilhamento
test/       testes de unidade e integração
e2e/        testes de navegador
docs/       identidade visual e arquitetura
capturas/   prints 1440/390
```

## Configuração

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `4317` | porta do servidor |
| `FAL_KEY` | vazio | chave do fal.ai; vazia = simulador local |
| `PUBLIC_URL` | vazio | URL HTTPS pública (webhook + foto para o provedor) |
| `KADRA_DATA_DIR` | `data` | SQLite e arquivos de geração |
| `KADRA_RETENTION_DAYS` | `1` | dias até a auto-exclusão |
| `KADRA_DAILY_LIMIT` | `20` | gerações por usuário/dia |
| `KADRA_SIM_MS` | `9000` | duração do simulador local (ms) |
| `KADRA_POLL_MS` | `4000` | intervalo do polling de reserva (ms) |
| `KADRA_SEED` | `1` | `0` desliga a conta semeada e as cenas de exemplo no boot |
| `SESSION_SECRET` | dev | troque em produção |
| `STRIPE_SECRET_KEY` | vazio | Stripe Checkout para venda de créditos |
| `STRIPE_WEBHOOK_SECRET` | vazio | segredo de assinatura de `/api/webhooks/stripe` (`checkout.session.completed`, `checkout.session.async_payment_succeeded`) |
| `PAYMENT_PROVIDER` | vazio | opcional; `stripe` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | vazio (`SMTP_PORT` `587`) | e-mail de recuperação de senha; o link usa `PUBLIC_URL` |

Identidade e decisões de design: [docs/identidade.md](docs/identidade.md).
Arquitetura e fluxo da fila: [docs/arquitetura.md](docs/arquitetura.md).

Licença MIT.
