import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { defineConfig, type Plugin } from "vite";
import { headersFile } from "./src/shared/security.ts";

/** Writes dist/client/_headers from src/shared/security.ts, so the shop's files get the Worker's headers. */
function securityHeadersFile(): Plugin {
  return {
    name: "security-headers-file",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "_headers", source: headersFile() });
    },
  };
}

/**
 * Writes dist/client/nanoterra-kit.css: the kit's stylesheet of the Sign in from Nanoterra screens, as it is in the
 * installed version (never a copy in the repository). The screens link it first and public/nanoterra.css after it.
 */
function nanoterraKitCss(): Plugin {
  return {
    name: "nanoterra-kit-css",
    generateBundle() {
      const file = createRequire(import.meta.url).resolve("@nano133/nanoterra/connect/style.css");
      this.emitFile({ type: "asset", fileName: "nanoterra-kit.css", source: readFileSync(file, "utf8") });
    },
  };
}

// The build has no page of its own: the page is the engine build's, and the Worker adds /shop/shop.css and /shop/shop.js
// to it (src/worker/game.ts). So the two files keep one name each.
export default defineConfig({
  // This folder's own TypeScript settings, by name. Without the name, the build looks for the nearest tsconfig.json that
  // lists a file, and for a file that this folder's tsconfig.json does not list it goes to the folder above: in a game of
  // your own that folder is the Godot project.
  tsconfig: "tsconfig.client.json",
  plugins: [securityHeadersFile(), nanoterraKitCss()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    target: "es2022",
    cssCodeSplit: false,
    rollupOptions: {
      input: { shop: "src/client/main.ts" },
      output: {
        entryFileNames: "shop/[name].js",
        chunkFileNames: "shop/chunks/[name]-[hash].js",
        assetFileNames: (asset) => (asset.names?.some((n) => n.endsWith(".css")) ? "shop/shop.css" : "shop/chunks/[name]-[hash][extname]"),
      },
    },
  },
});
