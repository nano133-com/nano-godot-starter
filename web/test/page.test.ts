// What the Godot page needs from this Worker: a policy that lets the engine run and nothing more, the right
// answer for each file of the build, and a line of state that the game's scripts can read. And the
// admin's page (/admin): the Worker's own answer, with a policy of its own.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readLine } from "@nano133/nanoterra/engine";
import { OUTFITS, stateLine } from "../src/shared/looks";
import { GAME } from "../src/shared/game";
import { adminContentSecurityPolicy, contentSecurityPolicy, headersFile, securityHeaders } from "../src/shared/security";
import { ADMIN_HTML } from "../src/worker/admin-page";
import type { Env } from "../src/worker/env";
import { gamePath, serveGame } from "../src/worker/game";
import worker from "../src/worker/index";
import { godotProject } from "../scripts/godot-project.mjs";

const rules = (policy: string) => new Map(policy.split("; ").map((r) => [r.split(" ")[0]!, r.split(" ").slice(1)]));

describe("the headers", () => {
  it("allow what the game's page does, and nothing more", () => {
    const p = rules(contentSecurityPolicy("abc"));
    expect(p.get("default-src")).toEqual(["'none'"]);
    // The page's own inline blocks by nonce, and WebAssembly; never 'unsafe-inline' or 'unsafe-eval'.
    expect(p.get("script-src")).toEqual(["'self'", "'nonce-abc'", "'wasm-unsafe-eval'", "https://challenges.cloudflare.com"]);
    expect(p.get("style-src")).toEqual(["'self'", "'nonce-abc'"]);
    expect(p.get("connect-src")).toEqual(["'self'"]);
    expect(p.get("frame-ancestors")).toEqual(["'none'"]);
    expect(contentSecurityPolicy("abc")).not.toMatch(/unsafe-inline|'unsafe-eval'/);
  });

  it("give the shop's own files (no nonce) a policy with no inline script at all", () => {
    expect(rules(contentSecurityPolicy(null)).get("script-src")).toEqual(["'self'", "'wasm-unsafe-eval'", "https://challenges.cloudflare.com"]);
  });
});

describe("a game file's address", () => {
  it("is the page, or a file that the Godot export writes beside it", () => {
    expect(gamePath("/")).toBe("index.html");
    expect(gamePath("/index.html")).toBe("index.html");
    for (const p of ["/index.js", "/index.wasm", "/index.pck", "/index.png", "/index.icon.png", "/index.apple-touch-icon.png", "/index.audio.worklet.js", "/index.audio.position.worklet.js", "/level-2.pck"])
      expect(gamePath(p), p).toBe(p.slice(1));
  });

  it("is never another file of the site, a folder, a packed file by its own name, or a path that climbs", () => {
    for (const p of ["/game/index.html", "/game/index.js", "/_headers", "/index.wasm.br", "/index./../secret", "/a/..%2f..%2fb.pck", "/assets//x", "/shop/shop.js", "/admin/admin.js", "/other.js", "/nano-game.json", "/%E0%A4%A"]) expect(gamePath(p), p).toBeNull();
  });
});

/** The site's files in memory: the game's build is the folder /game of them. */
function siteFiles(files: Record<string, string>): { fetcher: Fetcher; asked: string[] } {
  const asked: string[] = [];
  const fetcher = {
    async fetch(req: Request) {
      const path = decodeURIComponent(new URL(req.url).pathname);
      asked.push(path);
      if (!(path in files)) return new Response(null, { status: 404 });
      const etag = `"${path.length}-${files[path]!.length}"`;
      if (req.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
      return new Response(req.method === "HEAD" ? null : files[path]!, { status: 200, headers: { ETag: etag, "Content-Type": "application/octet-stream", "Content-Length": String(files[path]!.length) } });
    },
  } as unknown as Fetcher;
  return { fetcher, asked };
}

describe("a game file's answer", () => {
  const PAGE = "<!DOCTYPE html><html><head><style>body{margin:0}</style></head><body><canvas id=\"canvas\"></canvas><script src=\"index.js\"></script><script>new Engine({})</script></body></html>";
  const site = siteFiles({ "/game/index.html": PAGE, "/game/index.js": "ENGINE", "/game/index.wasm.br": "PACKED", "/game/index.pck": "PACK", "/game/index.png": "PNG", "/game/index.audio.worklet.js": "SOUND", "/secret.txt": "no" });
  const env = { ASSETS: site.fetcher } as unknown as Env;
  const get = (path: string, headers: Record<string, string> = {}, method = "GET") => serveGame(new Request(`http://game.test${path}`, { method, headers }), env);

  it("gives each file the type of its name (a browser runs a script and compiles WebAssembly only with the right one)", async () => {
    for (const [path, type] of [["/index.js", "text/javascript"], ["/index.pck", "application/octet-stream"], ["/index.png", "image/png"], ["/index.audio.worklet.js", "text/javascript"]] as const) {
      const r = await get(path);
      expect(r.status, path).toBe(200);
      expect(r.headers.get("Content-Type"), path).toBe(type);
      expect(r.headers.get("Content-Encoding"), path).toBeNull();
      // The names have no hash: the browser asks each time, and the ETag makes that a short answer.
      expect(r.headers.get("Cache-Control"), path).toBe("no-cache");
      expect(r.headers.get("X-Content-Type-Options"), path).toBe("nosniff");
    }
    expect(await (await get("/index.js")).text()).toBe("ENGINE");
  });

  it("answers the engine from its packed file, as WebAssembly with Brotli named", async () => {
    const r = await get("/index.wasm");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/wasm");
    expect(r.headers.get("Content-Encoding")).toBe("br");
    // Nothing between the Worker and the browser may pack the packed bytes again.
    expect(r.headers.get("Cache-Control")).toBe("no-cache, no-transform");
  });

  it("gives a short answer when the browser has the file", async () => {
    const r = await get("/index.js");
    expect((await get("/index.js", { "If-None-Match": r.headers.get("ETag")! })).status).toBe(304);
  });

  it("is 404 outside the build, and 405 for anything but a read", async () => {
    expect((await get("/index.nope.js")).status).toBe(404);
    expect((await get("/secret.txt")).status).toBe(404);
    expect((await get("/game/index.html")).status).toBe(404);
    expect((await get("/index.wasm.br")).status).toBe(404);
    expect((await get("/index.js", {}, "POST")).status).toBe(405);
  });

  it("only ever reads the build's own folder of the site's files", async () => {
    site.asked.length = 0;
    // (The page itself is not asked here: its answer needs HTMLRewriter, which only the Workers runtime has.)
    for (const p of ["/index.js", "/index.wasm", "/secret.txt", "/index./../secret.txt", "/game/index.html"]) await get(p);
    for (const asked of site.asked) expect(asked.startsWith("/game/"), asked).toBe(true);
  });
});

// The game's own scripts, whatever its files are named and wherever they are: every .gd file of the Godot project, as
// one text. The project is the folder above this one in a game of the owner's own, and ../godot in the starter
// (scripts/godot-project.mjs). The tests below name no file of the game, so they hold for a game that copied this
// folder. A folder with a .gdignore file is not the game's (the editor does not read it either): this folder, the
// build.
const project = godotProject();
const sourceFiles = (dir: string, kind: RegExp): string[] => {
  const entries = readdirSync(dir, { withFileTypes: true });
  if (entries.some((e) => e.name === ".gdignore")) return [];
  return entries.flatMap((e) => (e.isDirectory() ? (e.name.startsWith(".") || e.name === "node_modules" ? [] : sourceFiles(`${dir}/${e.name}`, kind)) : kind.test(e.name) ? [`${dir}/${e.name}`] : []));
};
/** True when the text holds the word as a whole text of its own: 'word' or "word". */
const quoted = (text: string, word: string) => ["'", '"'].some((q) => text.includes(q + word + q));
const gameScripts = () => sourceFiles(project, /\.gd$/).map((f) => readFileSync(f, "utf8")).join("\n");

describe("the line of state for the game", () => {
  // The game's reader (the starter's: starter_game.gd) takes these words, and the game's half keeps 255 characters.
  const line = /^body=[0-9a-f]{6} hat=(none|cap|beanie|crown|tophat)( hatcolor=[0-9a-f]{6})? sheet=[01]$/;
  it("is one short ASCII line for every look of looks.json", () => {
    for (const look of OUTFITS)
      for (const open of [true, false]) {
        const text = stateLine(look, open);
        expect(text, look.id).toMatch(line);
        expect(text.length).toBeLessThan(255);
      }
  });
  it("names only the words that the game's scripts read", () => {
    // Each word as a whole text of its own, in either kind of quotation mark: 'body' or "body".
    const scripts = gameScripts();
    for (const word of ["body", "hat", "hatcolor", "sheet", "cap", "beanie", "crown", "tophat"]) expect(quoted(scripts, word), `the game's scripts have no '${word}'`).toBe(true);
  });
});

describe("the lines that the game tells the page", () => {
  it("are read as a name and words", () => {
    expect(readLine("  worn body=none hat=cap  hatcolor=1c6e4f sheet=1 ")).toEqual({ name: "worn", words: { body: "none", hat: "cap", hatcolor: "1c6e4f", sheet: "1" } });
    expect(readLine("")).toEqual({ name: "", words: {} });
  });
  it("say the worn look back in the words that the page's reader reads", () => {
    // The game writes the line "worn body=… hat=… hatcolor=… sheet=…" as texts joined with +, or as one format string.
    // Four pieces, in this order: "worn body=" at the start of a text, then " hat=", " hatcolor=" and " sheet=", each
    // with its one space, at the start of a text or right after a format word (%s or %d).
    const scripts = gameScripts();
    const start = scripts.search(/['"]worn body=/);
    expect(start, "the game's scripts have no text that starts with: worn body=").toBeGreaterThanOrEqual(0);
    let rest = scripts.slice(start + 1);
    for (const piece of [" hat=", " hatcolor=", " sheet="]) {
      const at = rest.search(new RegExp("(['\"]|%[sd])" + piece));
      expect(at, `after "worn body=", the game's scripts have no piece "${piece}" (at the start of a text, or after %s or %d)`).toBeGreaterThanOrEqual(0);
      rest = rest.slice(at + 1);
    }
  });
  it("go through the names that the two halves put on the window (the kit's page half uses exactly these)", () => {
    // The game's half gives its functions as window.nanoGodot; the page's godot.ts makes the kit's window.nanoPage of them.
    const half = gameScripts();
    expect(half.includes("nanoGodot"), "the game's scripts have no nanoGodot (addons/nano_page is not in the project)").toBe(true);
    for (const name of ["nano-game", "nano-godot"]) expect(quoted(half, name), `the game's scripts have no '${name}'`).toBe(true);
    const wrap = readFileSync("src/client/godot.ts", "utf8");
    for (const name of ["nanoGodot", '"nano-godot"', "nanoPage", '"nano-page"']) expect(wrap, name).toContain(name);
    for (const hook of ["line", "body", "pose", "motion", "bodyLimit", "poseLimit"]) expect(half, hook).toContain(`hooks.${hook} = `);
    const kit = readFileSync("node_modules/@nano133/nanoterra/src/engine/index.ts", "utf8");
    for (const name of ["nanoPage", '"nano-game"', '"nano-page"']) expect(kit, name).toContain(name);
  });
});

describe("the admin's page", () => {
  /** Site files that count their reads. The admin's page must never come from them. */
  const reads: string[] = [];
  const files = { fetch: async (req: Request) => (reads.push(new URL(req.url).pathname), new Response(null, { status: 404 })) } as unknown as Fetcher;
  const env = { DB: undefined as unknown as D1Database, ASSETS: files } satisfies Env;
  const ask = (path: string, method = "GET") => worker.fetch(new Request(`http://game.test${path}`, { method }), env);

  it("is the Worker's own answer at /admin: a page with no data, that loads the admin's two files", async () => {
    reads.length = 0;
    const r = await ask("/admin");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("Cache-Control")).toBe("no-cache");
    const html = await r.text();
    expect(html).toBe(ADMIN_HTML);
    expect(html).toContain('<link rel="stylesheet" href="/admin/admin.css" />');
    expect(html).toContain('<script type="module" src="/admin/admin.js"></script>');
    expect(html).toContain('<div id="admin-panel"></div>');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    // The game's name is text, never markup: an apostrophe in it is written as a code.
    expect(html).toContain(`<title>Admin · ${GAME.name.replace(/'/g, "&#39;")}</title>`);
    // No inline script, no inline style and no address: the page's policy allows no inline block, and the page holds no data.
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)|<style|\sstyle=|\son[a-z]+=|nano_/);
    expect(reads).toEqual([]);
  });

  it("names the two files as the admin's build writes them", () => {
    const build = readFileSync("vite.admin.config.ts", "utf8");
    expect(build).toContain('input: { admin: "src/client/admin.ts" }');
    expect(build).toContain('entryFileNames: "admin/[name].js"');
    expect(build).toContain('"admin/admin.css"');
    expect(readFileSync("package.json", "utf8")).toContain('"build": "vite build && vite build --config vite.admin.config.ts"');
  });

  it("has a policy of its own: this site's files only, and nothing that the game's page needs", async () => {
    const r = await ask("/admin");
    const policy = r.headers.get("Content-Security-Policy")!;
    expect(policy).toBe(adminContentSecurityPolicy());
    const p = rules(policy);
    expect(p.get("default-src")).toEqual(["'none'"]);
    expect(p.get("script-src")).toEqual(["'self'", "https://challenges.cloudflare.com"]);
    expect(p.get("style-src")).toEqual(["'self'"]);
    expect(p.get("img-src")).toEqual(["'self'"]);
    expect(p.get("connect-src")).toEqual(["'self'"]);
    expect(p.get("frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    expect(p.get("base-uri")).toEqual(["'none'"]);
    expect(p.get("form-action")).toEqual(["'self'"]);
    expect(p.get("frame-ancestors")).toEqual(["'none'"]);
    expect(policy).not.toMatch(/unsafe|nonce-|blob:|data:|sha256-/);
  });

  it("has the other security headers of every answer of the Worker", async () => {
    const r = await ask("/admin");
    for (const [name, value] of Object.entries(securityHeaders())) if (name !== "Content-Security-Policy") expect(r.headers.get(name), name).toBe(value);
    expect(r.headers.get("X-Frame-Options")).toBe("DENY");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(r.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });

  it("answers a HEAD with no body, and refuses anything but a read", async () => {
    const head = await ask("/admin", "HEAD");
    expect(head.status).toBe(200);
    expect(head.headers.get("Content-Security-Policy")).toBe(adminContentSecurityPolicy());
    expect(await head.text()).toBe("");
    const post = await ask("/admin", "POST");
    expect(post.status).toBe(405);
    expect(post.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("has one address: another spelling is a file that the game does not have", async () => {
    for (const path of ["/admin/", "/admin.html", "/Admin", "/admin/index.html"]) expect((await ask(path)).status, path).toBe(404);
  });

  it("is not the game's policy: the game's page may compile WebAssembly, the admin's may not", () => {
    const game = rules(contentSecurityPolicy("abc"));
    const admin = rules(adminContentSecurityPolicy());
    expect(game.get("script-src")).toContain("'wasm-unsafe-eval'");
    expect(admin.get("script-src")).not.toContain("'wasm-unsafe-eval'");
    // The _headers file (the shop's and the admin's static files) carries the game's list with no nonce.
    expect(headersFile()).toContain(`  Content-Security-Policy: ${contentSecurityPolicy(null)}\n`);
    expect(headersFile()).not.toContain(adminContentSecurityPolicy());
  });

  it("gives the admin's two files the shop's rule in the _headers file: ask each time, and keep a chunk for a year", () => {
    expect(headersFile()).toContain("/admin/*\n  Cache-Control: no-cache\n");
    expect(headersFile()).toContain("/admin/chunks/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n");
  });
});
