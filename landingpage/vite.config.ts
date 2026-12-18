import { resolve } from "node:path";
import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwind from "@tailwindcss/vite";
import { fontPlugin } from "./scripts/font-plugin.ts";

export default defineConfig({
  plugins: [solid(), tailwind(), fontPlugin(resolve(import.meta.dirname, "../font"))],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "editor", test: /node_modules\/@codemirror\/(state|view|commands|language)\// },
            { name: "grammars", test: /node_modules\/(@lezer\/|@codemirror\/lang-)/ },
          ],
        },
      },
    },
  },
  resolve: { alias: { "~": resolve(import.meta.dirname, "src") } },
});
