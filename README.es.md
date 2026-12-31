# Kadra — foto quieta, escena en movimiento

[English](README.md) · [Português](README.pt-BR.md) · **[Español](README.es.md)**

PWA de generación de video en cola: una foto (y, si se quiere, un video corto
de movimiento de hasta 15s) entra en la cola y vuelve como escena 9:16 lista
para descargar y compartir. Estado en vivo, biblioteca, créditos y
autoeliminación de los archivos después de 24 horas.

![Página de inicio de Kadra en 1440px](capturas/landing-1440.png)

| Crear | Biblioteca | Móvil |
|---|---|---|
| ![Pantalla de crear](capturas/criar-1440.png) | ![Biblioteca](capturas/biblioteca-1440.png) | ![Página de inicio en móvil](capturas/landing-390.png) |

## Sin clave (por defecto, sin costo)

Sin `FAL_KEY` no se llama a ningún proveedor pago: un simulador local arma un
MP4 real a partir de la foto (movimiento de cámara vía ffmpeg). El flujo
completo funciona: crear → cola → renderizando → listo → biblioteca →
descargar/compartir, con créditos, cancelación y reembolso.

El primer arranque crea una cuenta local, `studio@kadra.app` / `kadra1234`, con
24 créditos y tres escenas de ejemplo. En un servidor público, use `KADRA_SEED=0`.

## Activando el proveedor real (fal.ai)

La clave va **solo en el servidor**, fuera de git:

```bash
cp .env.example .env
# edite .env y complete:
# FAL_KEY=<clave de fal.ai>
# PUBLIC_URL=https://su-dominio.example   # HTTPS público, para webhook y descarga de la foto
npm run build
npm start
```

Con `FAL_KEY` presente, el envío va a la cola de fal.ai
(`https://queue.fal.run/<modelo>`, header `Authorization: Key <FAL_KEY>`), con
`fal_webhook` apuntando a `PUBLIC_URL/api/webhooks/fal`. Modelos configurados:
Kling 2.6 Pro, Luma Ray 2 y MiniMax Hailuo (catálogo en `src/domain.ts`,
fácil de cambiar el endpoint).

## Cómo funciona la cola

```mermaid
sequenceDiagram
    participant App as PWA
    participant Kadra as Servidor Kadra
    participant Fal as fal.ai (cola)
    App->>Kadra: foto + video ≤15s + escena (multipart)
    Kadra->>Kadra: valida tipo/tamaño/duración, debita créditos
    Kadra->>Fal: POST queue.fal.run/<modelo>?fal_webhook=...
    Fal-->>Kadra: request_id
    Kadra-->>App: En cola (SSE)
    Fal->>Kadra: webhook firmado (Ed25519 vía JWKS)
    Kadra->>Kadra: descarga el MP4, marca Listo
    Kadra-->>App: Listo (SSE) → biblioteca, descarga, enlace
    Note over Kadra: sin webhook, el polling de reserva consulta el estado;<br/>error/cancelación devuelve créditos;<br/>los archivos desaparecen después de 24h
```

- **Webhook verificado**: firma Ed25519 sobre
  `request_id \n user_id \n timestamp \n sha256(cuerpo)`, claves del JWKS
  oficial (`https://rest.fal.ai/.well-known/jwks.json`), tolerancia de ±300s,
  handler idempotente para reentregas.
- **Polling de reserva**: un worker consulta el estado de los jobs activos; si
  el webhook no llega, el resultado se busca de la misma forma.
- **Reintento**: el envío al proveedor intenta 3 veces; un error final
  devuelve los créditos y muestra el motivo.
- **Autoeliminación**: `expira_em` por job (por defecto 1 día); el worker borra
  foto, referencia y resultado y marca la generación como expirada.
- **Límite de costo**: créditos por generación (5s a partir de 4), límite
  diario configurable y saldo debitado antes del envío.

## Créditos y facturación

Se abre desde el menú de la cuenta. Paquetes sueltos de 10, 60 y 200 créditos:
Pix, boleto o tarjeta en 1–12x (cuota mínima de R$ 5), la mitad ahora y el resto
en 7 días, historial y recibo imprimible. Los créditos se venden mediante Stripe Checkout y se añaden después de que un webhook firmado confirme el pago. Sin `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`, la compra no está disponible. En modo de prueba, un diálogo explica cómo simular el pago.

![Créditos y facturación](capturas/creditos-1440.png)

## Enlaces compartidos

Un video listo obtiene un enlace público válido por 24 horas como máximo. Solo
se guarda el hash del token; la página muestra emisor, código del clip y
validez, y pide confirmación antes de mostrar el video.

## PWA offline-first

Manifest + service worker: la app se instala en la pantalla de inicio, la
biblioteca en caché sigue visible sin conexión y una creación hecha offline
queda guardada en el dispositivo y se envía sola al reconectar.

## Ejecutando

Requiere Node ≥ 22.5 y `ffmpeg` en el PATH (usado por el simulador).

```bash
npm install
npm run build
npm start            # http://localhost:4317
```

Desarrollo: `npm run dev` (servidor con watch + Vite con proxy).

## Verificación

```bash
npm run check        # typecheck + lint + formato
npm test             # vitest: dominio, cliente fal.ai, webhook, API completa
npm run build && npm run test:e2e   # playwright: ciclo completo, axe, PWA
npm run screenshots  # capturas 1440/390 en capturas/
```

## Estructura

```
src/        servidor Hono + SQLite (node:sqlite): auth, jobs, cola, webhook,
            créditos/pago, simulador ffmpeg, cliente fal.ai
web/        PWA en TypeScript (sin framework): landing, crear, cola,
            biblioteca, créditos, página pública para compartir
test/       pruebas de unidad e integración
e2e/        pruebas de navegador
docs/       identidad visual y arquitectura
capturas/   capturas 1440/390
```

## Configuración

| Variable | Por defecto | Uso |
|---|---|---|
| `PORT` | `4317` | puerto del servidor |
| `FAL_KEY` | vacío | clave de fal.ai; vacía = simulador local |
| `PUBLIC_URL` | vacío | URL HTTPS pública (webhook + foto para el proveedor) |
| `KADRA_DATA_DIR` | `data` | SQLite y archivos de generación |
| `KADRA_RETENTION_DAYS` | `1` | días hasta la autoeliminación |
| `KADRA_DAILY_LIMIT` | `20` | generaciones por usuario/día |
| `KADRA_SIM_MS` | `9000` | duración del simulador local (ms) |
| `KADRA_POLL_MS` | `4000` | intervalo del polling de reserva (ms) |
| `KADRA_SEED` | `1` | `0` desactiva la cuenta sembrada y las escenas de ejemplo al arrancar |
| `SESSION_SECRET` | dev | cambiar en producción |
| `STRIPE_SECRET_KEY` | vacío | Stripe Checkout para la venta de créditos |
| `STRIPE_WEBHOOK_SECRET` | vacío | secreto de firma de `/api/webhooks/stripe` (`checkout.session.completed`, `checkout.session.async_payment_succeeded`) |
| `PAYMENT_PROVIDER` | vacío | opcional; `stripe` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | vacío (`SMTP_PORT` `587`) | correo de recuperación de contraseña; el enlace usa `PUBLIC_URL` |

Identidad y decisiones de diseño: [docs/identidade.md](docs/identidade.md).
Arquitectura y flujo de la cola: [docs/arquitetura.md](docs/arquitetura.md).

Licencia MIT.
