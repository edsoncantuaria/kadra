# Kadra — still photo, moving scene

**[English](README.md)** · [Português](README.pt-BR.md) · [Español](README.es.md)

Queue-based AI video PWA: a photo (and, if wanted, a short motion-reference
clip up to 15s) goes into the queue and comes back as a 9:16 scene ready to
download and share. Live status, library, credits and automatic file deletion
after 7 days.

![Kadra landing page at 1440px](capturas/landing-1440.png)

| Create | Library | Mobile |
|---|---|---|
| ![Create screen](capturas/criar-1440.png) | ![Library](capturas/biblioteca-1440.png) | ![Landing page on mobile](capturas/landing-390.png) |

## Test mode (default, no cost)

Without a configured key, no paid provider is called. A local simulator
builds a real MP4 from the uploaded photo (camera movement via ffmpeg), with
a **SIMULADOR** stamp burned into the frame and a test-mode label across the
whole interface. The entire flow works: create → queue → processing → ready →
library → download/share, with credits, cancellation and refund.

Demo account (created on first boot): `demo@kadra.app` / `kadra1234`, with
24 credits and three sample scenes in the library.

## Enabling the real provider (fal.ai)

The key goes **server-side only**, outside git:

```bash
cp .env.example .env
# edit .env and fill in:
# FAL_KEY=<fal.ai key>
# PUBLIC_URL=https://your-domain.example   # public HTTPS, for webhook and photo download
npm run build
npm start
```

With `FAL_KEY` present, submission goes to the fal.ai queue
(`https://queue.fal.run/<model>`, header `Authorization: Key <FAL_KEY>`),
with `fal_webhook` pointing to `PUBLIC_URL/api/webhooks/fal`. Configured
models: Kling 2.6 Pro, Luma Ray 2 and MiniMax Hailuo (catalog in
`src/domain.ts`, endpoint easy to swap).

## How the queue works

```mermaid
sequenceDiagram
    participant App as PWA
    participant Kadra as Kadra server
    participant Fal as fal.ai (queue)
    App->>Kadra: photo + video ≤15s + scene (multipart)
    Kadra->>Kadra: validate type/size/duration, debit credits
    Kadra->>Fal: POST queue.fal.run/<model>?fal_webhook=...
    Fal-->>Kadra: request_id
    Kadra-->>App: Queued (SSE)
    Fal->>Kadra: signed webhook (Ed25519 via JWKS)
    Kadra->>Kadra: download the MP4, mark Ready
    Kadra-->>App: Ready (SSE) → library, download, link
    Note over Kadra: without a webhook, fallback polling checks status;<br/>error/cancellation refunds credits;<br/>files disappear after 7 days
```

- **Verified webhook**: Ed25519 signature over
  `request_id \n user_id \n timestamp \n sha256(body)`, keys from the official
  JWKS (`https://rest.fal.ai/.well-known/jwks.json`), ±300s tolerance,
  idempotent handler for redeliveries.
- **Fallback polling**: a worker checks the status of active jobs; if the
  webhook does not arrive, the result is fetched the same way.
- **Retry**: submission to the provider tries 3 times; a final error refunds
  the credits and shows the reason.
- **Automatic deletion**: `expira_em` per job (default 7 days); the worker
  deletes photo, reference and result and marks the generation as expired.
- **Cost limit**: credits per generation (5s from 4), configurable daily
  limit and balance debited before submission.

## Credits and payment (demo)

Plans Avulso (10 credits), Criador (60/month) and Estúdio (200/month),
labeled demo prices. Full checkout: Pix, boleto or card in 1–12 installments
(minimum installment of R$ 5), option to pay half now and the rest in 7 days
with credits released immediately, button to settle the remainder, printable
receipt and credit statement. No real charge is made in this version.

![Credits and demo payment](capturas/creditos-1440.png)

## Offline-first PWA

Manifest + service worker: the app installs to the home screen, the cached
library stays visible without a connection, and a creation made offline is
kept on the device and sent automatically when back online.

## Running

Requires Node ≥ 22.5 and `ffmpeg` on PATH (used by the simulator).

```bash
npm install
npm run build
npm start            # http://localhost:4317
```

Development: `npm run dev` (server with watch + Vite with proxy).

## Verification

```bash
npm run check        # typecheck + lint + format
npm test             # vitest: domain, fal.ai client, webhook, full API
npm run build && npm run test:e2e   # playwright: full cycle, axe, PWA
npm run screenshots  # 1440/390 screenshots in capturas/
```

## Structure

```
src/        Hono + SQLite (node:sqlite) server: auth, jobs, queue, webhook,
            credits/payment, ffmpeg simulator, fal.ai client
web/        TypeScript PWA (no framework): landing, create, queue,
            library, credits, public share page
test/       unit and integration tests
e2e/        browser tests
docs/       visual identity and architecture
capturas/   1440/390 screenshots
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4317` | server port |
| `FAL_KEY` | empty | fal.ai key; empty = test mode |
| `PUBLIC_URL` | empty | public HTTPS URL (webhook + photo for the provider) |
| `KADRA_DATA_DIR` | `data` | SQLite and generation files |
| `KADRA_RETENTION_DAYS` | `7` | days until automatic deletion |
| `KADRA_DAILY_LIMIT` | `20` | generations per user/day |
| `KADRA_SIM_MS` | `9000` | test-mode simulator duration in ms |
| `KADRA_POLL_MS` | `4000` | fallback polling interval in ms |
| `KADRA_SEED` | `1` | `0` disables demo account and sample scenes on boot |
| `SESSION_SECRET` | dev | change in production |

Design identity and decisions: [docs/identidade.md](docs/identidade.md).
Architecture and queue flow: [docs/arquitetura.md](docs/arquitetura.md).

MIT license.
