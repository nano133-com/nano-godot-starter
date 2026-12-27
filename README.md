# nano133 Godot starter

A small Godot 4 web game that sells looks (cosmetics) for Nano (XNO) with the nano133 kit
([`@nano133/nanoterra`](https://www.npmjs.com/package/@nano133/nanoterra)). It is the model for a Godot game, as the
[nano133 Cocos Creator starter](https://github.com/nano133-com/nano-cocos-starter) is for a Cocos Creator game, the
[nano133 Unity starter](https://github.com/nano133-com/nano-unity-starter) is for a Unity game, the
[nano133 Unreal starter](https://github.com/nano133-com/nano-unreal-starter) is for an Unreal game and the
[nano133 game starter](https://github.com/nano133-com/nano-game-starter) is for a three.js game.

The money goes straight from the player's wallet to the creator's address. No server holds a key. nano133 takes no cut.

**This starter online, in test mode:** [nano-godot-proof.nano133.workers.dev](https://nano-godot-proof.nano133.workers.dev).
It takes no payment. No game of ours on this engine sells for real Nano yet.

**The guides:** [Put a Godot 4 game on the web](https://nano133.com/guides/put-a-godot-game-on-the-web) and
[Sell looks for Nano in a Godot 4 web game](https://nano133.com/guides/sell-looks-in-a-godot-web-game).

**What it is good for today:** a Godot 4.8 project (the standard build of the editor, GDScript), exported for the web
from the command line on macOS (Apple silicon). Another Godot version, an export made in the editor's window, and a
build on Windows or Linux are not tested. **A C# project is out of scope: Godot 4 does not export a C# project to the
web.** Use the standard build of Godot, not the .NET one.

**What was checked, and what was not.** In headless Chrome (software WebGL), at a phone's size upright (390 × 844) and
on its side (844 × 390), a tablet's (1024 × 1366) and a desktop's (1440 × 900): the game says what it shows 0.9 to 2.3
seconds after the page loads, the shop opens, and a look shows on the character, with no error in the console. The
same on the live address above, in test mode: 0.7 to 1.8 seconds. A game controller was checked with a stand-in (a script
in place of the browser's pad), in Chrome and in Playwright's WebKit. Not checked: a real phone, a real controller, Safari
itself, Firefox, a wallet sign-in on the live address, a real payment, sound, and the frame rate on a real device.

**What went wrong while we built it, and each fix:** [`LEARNED.md`](LEARNED.md).

## How it fits together

In a web build the game is a canvas inside a web page. The nano133 kit is JavaScript, and it runs in that page, over
the canvas. The game and the page tell each other a few facts, and no more.

```
the browser
  the page (the engine's own: index.html of the Web export)
    the canvas            Godot: the game (WebAssembly, WebGL 2)
    over the canvas       the kit: the Looks sheet, the pay sheet, the sign-in sheet   (web/src/client)
    between them          one line each way   (the game's half: godot/addons/nano_page/nano_page.gd;
                                               the page's half: the kit, through web/src/client/godot.ts)

Cloudflare
  a Worker                serves the build from its own static files, and adds the shop to the game's page
                          the kit's shop, sign-in and admin on a database (D1)          (web/src/worker)
```

A Godot game script is GDScript inside WebAssembly. It reaches the page through the engine's `JavaScriptBridge`. The
kit still runs in the page, not in the game: the page has the shop, the sign-in and the pay sheet, and the game holds
no key.

| Folder | What | For your own game |
|---|---|---|
| `godot/addons/nano_page/nano_page.gd` | The game's half of the bridge, the autoload `NanoPage`: it puts `window.nanoGodot` on the page and sends the game's lines as `nano-game` events | Copy the six files of `addons/nano_page` into your project (not the `.gd.uid` files: [`AGENTS.md`](AGENTS.md)) |
| `godot/addons/nano_page/nano_body.gd` | `NanoBody`: draws the player's Nanoterra character. The kit builds it in the page (`web/src/client/body.ts`), and the game only draws it. | It comes with the folder; use it if your game shows that character |
| `godot/addons/nano_page/check.gd`, `check.tscn` | The check of the scripts that `npm run godot` runs before an export | They come with the folder |
| `godot/addons/nano_page/plugin.cfg`, `plugin.gd` | The plugin: turned on in the editor, it adds the autoload `NanoPage` | They come with the folder |
| `godot/export_presets.cfg` | The export preset "Web": threads off | Make the same preset in your project |
| `godot/starter_game.gd` | The example game: a character on a small island. Tap to hop, or press A on a controller. Its words sit under the page's keys on every screen (`NanoPage.page_to_viewport`) | Read how it uses the bridge. Do not copy it. |
| `web/` | The Cloudflare Worker, and the kit's shop over the game's page | Copy the folder into your project, beside `project.godot`; set its names |

For a game that exists already, [`AGENTS.md`](AGENTS.md) has the whole list: "In a game of your own".

The scene file (`godot/main.tscn`) holds one node. `starter_game.gd` makes the camera, the light and every shape in
code, so that the whole game can be read in one file. A game made in the editor keeps its own scene.

The starter's game runs in the editor too. There is no page there: `NanoPage.line` stays `""`, `NanoPage.tell` does
nothing, and the game shows its own character.

## The bridge: one line each way

```gdscript
# The game. Read the page's newest line when it changes:
func _ready() -> void:
	NanoPage.changed.connect(_read)
	_read(NanoPage.line)

func _read(line: String) -> void:
	# "body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0": NanoPage.color, word and flag read one word each
	pass

# The game, when something happened:
NanoPage.tell("worn body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0")
```

```ts
// The page. Its half of the bridge is the kit's: import { tellGame, onGame } from "@nano133/nanoterra/engine".
tellGame("body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0");
onGame("round", (w) => ({ result: Number(w.result) }), (round) => { /* show it */ });
```

Two rules keep this safe:

1. **A line never decides money.** The page's line says what to show. Anyone can type it in the browser's console
   (`window.nanoPage.set("...")`), so a look may never change a rule of the game, and the game never tells the
   page that something is paid. The server alone decides what a player owns.
2. **A line is short, plain text.** 255 characters to the game, 200 to the page, ASCII words with `key=value`. No
   JSON, no code, and nothing from a player's hand goes into it.

**Why the page has a small file for Godot (`web/src/client/godot.ts`).** The kit looks for `window.nanoPage`, and two
of its calls there want an answer (`body` and `motion`). A function that GDScript gives to the page cannot answer a
value: the page gets `null`. So the game puts its functions on `window.nanoGodot`, and `godot.ts` makes the kit's
`window.nanoPage` from them. The game's half uses no `eval`: the page's security policy refuses text that becomes code.

The game stops its own clock while the line says `sheet=1`: a player who reads the shop loses nothing. The engine
hears a key only while its canvas has the focus. Godot's page gives the canvas the focus at the start, and the game
takes it again after a sheet closes (`starter_game.gd`; `AGENTS.md`, "Before you say that it works").

**A game controller** works. In play the engine reads it (Godot's own `InputEventJoypadButton`: A makes the character
hop). On the page the kit reads it (`web/src/client/pad.ts`): Start opens the keys at the top and the game waits, the
D-pad or the left stick moves along them, A presses one, and B goes back, in the shop and the sign-in too. The press
that closes a sheet does not act in the game: the page says `sheet=0` when the button is up again (`AGENTS.md`, "A
game controller").

**The player's character.** `GAME.character` in `web/src/shared/game.ts` is `"nanoterra"`: the player's body is the
kit's character, the one that a player has on Nanoterra. The kit builds it in the page (`@nano133/nanoterra/engine/body`)
and gives the game its shapes once and a pose each frame. `nano_body.gd` makes a mesh with two bones a vertex and a
`Skeleton3D`, and sets each bone's pose each frame: the graphics card moves the vertices, not the script. The colours
are on the vertices. The kit's first body has 10,596 vertices and 28 bones. With `"own"` the game shows its own body,
and a look gives it a colour and a hat.

## Build it

On a computer with Godot 4.8 (the standard build) and its export templates (in the editor: Editor, Manage Export
Templates), and Node 22.19 or newer. No editor window is needed for the build.

```sh
cd web
npm install
npm run godot       # the check of the scripts, then the Web export into ../godot/build: 5 to 6 seconds on our Mac
npm run game        # copies the export into the site's files, and packs the engine with Brotli
npm run check       # the type checks, the tests and the build
npm run up          # the game on this computer: it prints the address (http://localhost:8787 on our Mac)
```

`npm run godot` looks for the editor's program in this order: `--godot <program>` (`npm run godot -- --godot <program>`),
the `GODOT` environment variable, on macOS `/Applications/Godot.app/Contents/MacOS/Godot` when it is there, and a
program named `godot` in the PATH. A path to a `Godot.app` is fine: the script runs the program inside it. It prints
one result line:

```
WEBBUILD result=Succeeded scripts=5 seconds=6 build=<this folder>/godot/build
```

**It is done when the last line starts with `WEBBUILD result=Succeeded`** (exit code 0). A path may have a space in it.

Good to know about the build:

- **The engine's own exit code says nothing.** An export with a script that does not compile still ends with "DONE"
  and exit code 0, and the game then stops in the browser. So `npm run godot` checks the scripts first: the engine
  loads every `.gd` file of the project, with the project's autoloads there (`addons/nano_page/check.tscn`).
- **The check alone:** `npm run godot -- --check`, 2 to 3 seconds. It prints `WEBBUILD check=ok scripts=5 seconds=2`
  (exit code 0), or each fault as the engine says it and then `WEBBUILD check=Failed faults=3 seconds=3` (exit code 1):

  ```
  SCRIPT ERROR: Parse Error: Cannot assign a value of type "String" as "int". at: GDScript::reload (res://bad_one.gd:4)
  ```

  It finds a fault of a type too (`var hop: int = "high"`). One fault can print more than one line.
- **When nothing ran,** the line says why: `WEBBUILD result=Failed reason=no Godot program at "…"`,
  `reason=no project.godot in …` or `reason=no addons/nano_page/check.tscn in …`.
- **The three commands that the script runs,** each with `--headless --path <project>`: `--import`, then
  `--quit-after 600 res://addons/nano_page/check.tscn`, then `--export-release "Web" build/index.html`. The export's
  own output is in `godot/build/export.log`.
- **The sizes.** The engine, `index.wasm`, is 32.0 MB, and 7.7 MB packed with Brotli. `index.js` is 0.28 MB. The
  starter's own game, `index.pck`, is 22 KB. For the starter `npm run game` prints `9 files, 8.0 MB`: that is what
  goes online, and what a player's browser downloads. The engine is the same size for every game of this Godot
  version; the rest depends on the game, its pack and its pictures (a lab game with a pack of 40 KB: `8.1 MB`).
- **What we did not run:** the build on Windows or Linux, a build with the project open in the editor's window, and a
  Godot version other than 4.8.

[`web/README.md`](web/README.md) has the rest: a test player, how to put the game online, how to sell for real, the
admin.

## No engine logo

A new Godot project shows Godot's logo while it loads, and uses it as the page's icon (the export writes them as
`index.png` and `index.icon.png`). The starter ships neither: `boot_splash/show_image=false` in `godot/project.godot`,
and the splash picture and the icon are the starter's own `godot/icon.png`. Put your game's own picture there.

## An older copy of this starter

A game made from an older copy of this starter does not get new tool versions by itself. Vite 8.3.0 to 8.3.6 has a
critical fault in its development server ([GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)). In `web/`, run this line, then
`npm run check`, then deploy:

```sh
npm install -D --save-exact vite@8.3.8 wrangler@4.177.0 miniflare@5.20261217.1 @cloudflare/workers-types@5.20261217.1
```

Wrangler 4.177.0 needs Node 22.19 or newer.

## Licence

MIT, for this repository's own files. Godot's engine is MIT too (godotengine.org/license): the files that a Godot
export writes hold the engine, and they are not in this repository.
