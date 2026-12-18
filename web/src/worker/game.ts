// Serves the Godot web build, and puts the shop into the game's page.
//
// The build is a folder of the site's own files: public/game (the engine's "Web" export: index.html, and index.js,
// index.wasm.br, index.pck and a few small files beside it), which the build copies to dist/client/game.
// Cloudflare would answer those files by itself, but three things need the Worker, so the Worker runs first for
// every address under /game (wrangler.jsonc, "run_worker_first") and answers "not found" there:
//
//   - The page gets two lines as it goes out (the shop's stylesheet and script) and a nonce on its own inline
//     blocks (the one that starts the engine, and the page's styles), so the policy can stay strict. A new shop
//     needs no new game build.
//   - The engine (index.wasm, about 32 MB) is in the site's files packed with Brotli (index.wasm.br, about 7 MB:
//     `npm run game` packs it), because one file there may be 25 MiB at most. A browser can use it only when the
//     answer says "Content-Encoding: br" and carries the type application/wasm.
//   - Every file gets its type by the Worker's own list, and "ask again" as its cache rule: the build's file names
//     have no hash in them, so a new build must reach a player at once.
//
// So the game's page is "/", and its files are "/index.js", "/index.wasm", "/index.pck", as the page itself names them.

import { securityHeaders } from "../shared/security";
import type { Env } from "./env";

/** The folder of the game's build in the site's files. */
const FOLDER = "/game";

const TYPES: Record<string, string> = {
  wasm: "application/wasm",
  js: "text/javascript",
  mjs: "text/javascript",
  pck: "application/octet-stream",
  bin: "application/octet-stream",
  json: "application/json",
  html: "text/html; charset=utf-8",
  css: "text/css",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ttf: "font/ttf",
  woff: "font/woff",
  woff2: "font/woff2",
  txt: "text/plain; charset=utf-8",
};

/**
 * The files that the engine's export writes beside its page: every one starts with the page's name ("index."). And a
 * second pack of the game's own (a .pck file that a script loads), by any plain name.
 */
const BUILD_FILE = /^\/(index\.[A-Za-z0-9._-]+|[A-Za-z0-9_-]+\.pck)$/;

/** The path of a game file in the build ("index.html", "index.wasm"), or null when the address is not one. */
export function gamePath(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (path === "/" || path === "/index.html") return "index.html";
  if (path.includes("..") || path.includes("\\") || path.includes("//") || path.endsWith("/")) return null;
  // Nothing else of the site's files is a game file. A packed file has one address: the name of the file inside.
  return BUILD_FILE.test(path) && !path.endsWith(".br") ? path.slice(1) : null;
}

/** The type of a file, by the end of its name. */
const typeOf = (path: string): string => TYPES[path.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

const nonceText = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));

/** What the Worker adds to the game's page: the shop's stylesheet and script. Their files are the build's (dist/client/shop). */
const SHOP_TAGS = '<link rel="stylesheet" href="/shop/shop.css"><script type="module" src="/shop/shop.js"></script>';

const notHere = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** The game's page, with the shop in it and the security headers of a page. */
async function page(req: Request, env: Env): Promise<Response> {
  const file = await env.ASSETS.fetch(new Request(new URL(`${FOLDER}/index.html`, req.url), { method: "GET" }));
  if (file.status !== 200) return notHere();
  const nonce = nonceText();
  const headers = new Headers({ "Content-Type": TYPES.html!, "Cache-Control": "no-cache" });
  for (const [k, v] of Object.entries(securityHeaders(nonce))) headers.set(k, v);
  const out = new HTMLRewriter()
    // The page's own inline blocks: a nonce on each, so the policy needs no 'unsafe-inline'. A script with a src is covered by 'self'.
    .on("script:not([src])", { element: (e) => void e.setAttribute("nonce", nonce) })
    .on("style", { element: (e) => void e.setAttribute("nonce", nonce) })
    .on("head", { element: (e) => void e.append(SHOP_TAGS, { html: true }) })
    .transform(new Response(file.body, { headers }));
  return req.method === "HEAD" ? new Response(null, { status: 200, headers: out.headers }) : out;
}

/** Answers a GET or a HEAD for a file of the game. */
export async function serveGame(req: Request, env: Env): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const path = gamePath(new URL(req.url).pathname);
  if (!path) return notHere();
  if (path === "index.html") return page(req, env);

  // The same request (its method and its If-None-Match), for the file's place in the site's files. The engine is
  // there packed with Brotli.
  const brotli = path.endsWith(".wasm");
  const file = await env.ASSETS.fetch(new Request(new URL(`${FOLDER}/${path}${brotli ? ".br" : ""}`, req.url), req));
  if (file.status !== 200 && file.status !== 304) return notHere();

  const headers = new Headers();
  for (const name of ["ETag", "Content-Length"]) if (file.headers.has(name)) headers.set(name, file.headers.get(name)!);
  headers.set("Content-Type", typeOf(path));
  // The file names have no hash in them, so every address must ask again; the ETag makes that a short answer.
  headers.set("Cache-Control", brotli ? "no-cache, no-transform" : "no-cache");
  headers.set("X-Content-Type-Options", "nosniff");
  if (brotli) headers.set("Content-Encoding", "br");
  // encodeBody "manual": the body is Brotli already, and the Worker must not pack it again.
  return new Response(file.body, { status: file.status, headers, ...(brotli ? { encodeBody: "manual" as const } : {}) });
}
