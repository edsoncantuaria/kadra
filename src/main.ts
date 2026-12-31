import { serve } from "@hono/node-server";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { criarApp } from "./app.js";
import { loadConfig, modoTeste } from "./config.js";

const cfg = loadConfig();
const { app, seedDemo } = criarApp({ cfg });

if (cfg.seed) {
  await seedDemo().catch(() => undefined);
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const distWeb = join(process.cwd(), "dist-web");

app.get("*", (c) => {
  const path = c.req.path;
  if (path.startsWith("/api/")) return c.json({ erro: "not_found" }, 404);
  const seguro = normalize(path).replace(/^(\.\.[/\\])+/, "");
  const arquivo = join(distWeb, seguro);
  if (existsSync(arquivo) && extname(arquivo)) {
    return new Response(readFileSync(arquivo), {
      headers: {
        "Content-Type": MIME[extname(arquivo)] ?? "application/octet-stream",
        "Cache-Control": path.includes("/assets/")
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      },
    });
  }
  const index = join(distWeb, "index.html");
  if (existsSync(index)) {
    return new Response(readFileSync(index), {
      headers: { "Content-Type": MIME[".html"], "Cache-Control": "no-cache" },
    });
  }
  return c.text("Kadra: run npm run build to generate the web app.", 503);
});

serve({ fetch: app.fetch, port: cfg.port }, (info) => {
  console.log(
    `Kadra em http://localhost:${info.port} (${modoTeste(cfg) ? "modo teste, simulador" : "fal.ai conectado"})`,
  );
});
