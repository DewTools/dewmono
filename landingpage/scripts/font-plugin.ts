import { watch } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { webfonts } from "./webfonts.ts";

export function fontPlugin(root: string): Plugin {
  let bundle: Awaited<ReturnType<typeof webfonts>>;
  return {
    name: "dew-mono",
    async configResolved(config) {
      bundle = await webfonts(root, config.command === "serve");
    },
    transformIndexHtml() {
      return [
        { tag: "style", children: bundle.css, injectTo: "head-prepend" },
        {
          tag: "script",
          attrs: { id: "specimen", type: "application/json" },
          children: JSON.stringify(bundle.meta).replaceAll("<", "\\u003c"),
        },
      ];
    },
    generateBundle() {
      for (const [fileName, source] of bundle.assets) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.slice(1).split("?")[0] ?? "";
        const data = bundle.assets.get(name);
        if (!data) return next();
        res.setHeader(
          "Content-Type",
          name.endsWith(".woff2") ? "font/woff2" : "text/plain; charset=utf-8",
        );
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.end(data);
      });

      // The font builder atomically replaces files outside Vite's root.
      let timer: NodeJS.Timeout;
      let pending = Promise.resolve();
      const change = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          pending = pending
            .then(async () => {
              bundle = await webfonts(root, true);
              server.ws.send({ type: "full-reload" });
            })
            .catch((error) => {
              server.config.logger.error(error.message);
              server.ws.send({ type: "error", err: { message: error.message, stack: "" } });
            });
        }, 180);
      };
      const plan = watch(join(root, "src"), (_, file) => {
        if (file === "build-plan.toml") change();
      });
      const dist = watch(join(root, "dist"), { recursive: true }, (_, file) => {
        if (file && /^(ttf([/\\].*\.ttf)?|DewMono(Nerd)?-.*\.zip)$/.test(file)) change();
      });
      server.httpServer?.once("close", () => {
        clearTimeout(timer);
        plan.close();
        dist.close();
      });
    },
  };
}
