# Kadra — still photo, moving scene

Queue-based AI video PWA: a photo (plus an optional motion-reference clip up
to 15s) goes into a queue and comes back as a 9:16 scene ready to download
and share. Live status, library, credits and automatic file deletion after
24 hours.

![Kadra landing](capturas/landing-1440.png)

Without an API key a local simulator renders a real MP4 from the uploaded photo
with ffmpeg, and no paid provider is ever called. The first boot seeds a local
account, `studio@kadra.app` / `kadra1234` (`KADRA_SEED=0` disables it).

To use the real provider, set `FAL_KEY` and `PUBLIC_URL` in a server-side
`.env` (outside git) and restart. Jobs are submitted to the fal.ai queue
with a signed webhook (Ed25519 verified against the official JWKS), a
polling fallback, retries, credit refunds on error/cancel and a daily cap.

```bash
npm install
npm run build
npm start        # http://localhost:4317
npm run check && npm test && npm run test:e2e
```

Requires Node ≥ 22.5 and `ffmpeg` on PATH. Full documentation in English:
[README.md](README.md) · Portuguese: [README.pt-BR.md](README.pt-BR.md). MIT license.
