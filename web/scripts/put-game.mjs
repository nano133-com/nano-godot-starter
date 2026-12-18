// Copies a Godot web build into the site's files (public/game), where the Worker serves it from.
//
//   npm run game                       # from the Godot project's build folder
//   npm run game -- --from <folder>    # from another folder
//
// The Godot project is the folder above this one when that folder holds project.godot (a game of your own, with web
// inside the project), and ../godot when it does not (the starter): godot-project.mjs.
//
// The folder is the one that the engine's "Web" export writes: index.html, and index.js, index.wasm and index.pck
// beside it. Run `npm run build` (or `npm run up`, or `npm run deploy`) after it: the build copies public/ into
// dist/client.
//
// The engine itself (index.wasm) is about 32 MB, and one file of a Worker's static files may be 25 MiB at most. So
// this script packs it with Brotli (index.wasm.br, about 7 MB), and the Worker answers it with
// "Content-Encoding: br" (src/worker/game.ts). A player's browser downloads the 7 MB.

import { cp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { godotProject } from "./godot-project.mjs";

const at = process.argv.indexOf("--from");
const from = at > 0 && process.argv[at + 1] ? process.argv[at + 1] : `${godotProject()}/build`;
const to = "public/game";
const LIMIT = 25 * 1024 * 1024;

await stat(join(from, "index.html")).catch(() => {
  throw new Error(`${from} has no index.html: make the Godot build first (npm run godot), or give the folder of the engine's web export with --from`);
});
for (const name of ["index.js", "index.wasm", "index.pck"])
  await stat(join(from, name)).catch(() => {
    throw new Error(`${from} has no ${name}: it is not a Godot web export with the name index.html`);
  });

await rm(to, { recursive: true, force: true });
let bytes = 0;
let count = 0;
const packed = [];
await cp(from, to, {
  recursive: true,
  filter: async (source) => {
    if (source.endsWith(".DS_Store") || source.endsWith(".gdignore") || source.endsWith(".log")) return false;
    const s = await stat(source);
    if (s.isFile()) {
      // The engine goes in packed (below), never as it is.
      if (source.endsWith(".wasm")) return void packed.push(source), false;
      if (s.size > LIMIT) throw new Error(`${source} is ${(s.size / 1048576).toFixed(1)} MiB: one file of a Worker's static files may be 25 MiB at most. Make the game's data smaller (smaller pictures and sounds), or load a part of it from a second pack.`);
      bytes += s.size;
      count += 1;
    }
    return true;
  },
});
for (const source of packed) {
  const raw = await readFile(source);
  // Quality 9: a second or two, and within a few percent of the smallest size.
  const small = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  if (small.length > LIMIT) throw new Error(`${source} is ${(small.length / 1048576).toFixed(1)} MiB packed: one file may be 25 MiB at most.`);
  await writeFile(join(to, source.slice(from.length).replace(/^[/\\]/, "") + ".br"), small);
  bytes += small.length;
  count += 1;
}
console.log(`${count} files, ${(bytes / 1e6).toFixed(1)} MB, from ${from} in ${to}`);
