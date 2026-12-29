# AGENTS.md

Notes for an AI coding assistant (Claude Code, Codex, Cursor, Gemini and others) that helps a creator change this
game. The creator may not be a programmer: explain each change in plain words, and ask before anything that touches
money, sign-in or secrets.

## What this is

A Godot 4.8 game in GDScript, exported for the web (the "Web" export: WebAssembly and WebGL 2, the Compatibility
renderer, no threads), and a Cloudflare Worker (TypeScript) with a D1 database. The game sells **looks** (cosmetics)
for Nano (XNO) with the nano133 kit, the npm package `@nano133/nanoterra`. The money goes straight from the player's
wallet to the creator's address. The Worker holds **no key**: it only reads the Nano ledger to see that a payment came.

The kit is JavaScript. It runs in the web page, over the engine's canvas. The game's scripts are GDScript, and they
reach the page through the engine's `JavaScriptBridge`. **The shop, the sign-in and the pay sheet stay in the page's
code (`web/src/client`), never in the game's scripts.**

**GDScript only.** Godot 4 does not export a C# project to the web. Use the standard build of the editor, not the
.NET one.

| Path | What |
|---|---|
| `godot/addons/nano_page/nano_page.gd` | The game's half of the bridge, the autoload `NanoPage`: it puts `window.nanoGodot` on the page and sends the `nano-game` event. The signal `changed`, `line`, `tell`, and the readers `word`, `color`, `flag`; `hex`, `focus_game`, `release_keys` (lets go of held keys when a sheet opens), `page_to_viewport` (a point of the page in the viewport's pixels). A game uses it; a game seldom changes it. |
| `godot/addons/nano_page/nano_body.gd` | `NanoBody` (a `class_name`): draws the body that the page gives (the kit's character) as a mesh with a `Skeleton3D`. It tells the page a `body` line (`ok=1` or `ok=0`). See "The player's character". |
| `godot/addons/nano_page/check.gd`, `check.tscn` | The check of the scripts: it loads every `.gd` file of the project and counts the ones that do not compile. `npm run godot` runs it. |
| `godot/addons/nano_page/plugin.cfg`, `plugin.gd` | The editor plugin "Nano Page": turned on (Project Settings, Plugins), it adds the autoload `NanoPage`. The starter's `project.godot` lists the autoload already, and turns the plugin on too (`[editor_plugins]`). A game needs only the autoload line ("In a game of your own"). |
| `godot/starter_game.gd` | The example game. `_read` applies the page's line (the body's colour, the hat, the pause) and says the `worn` line back; `_place_words` puts its words under the page's keys. Safe to change. |
| `godot/main.tscn` | The scene: one node with `starter_game.gd`. The game makes the camera, the light, the shapes and the words in code. |
| `godot/project.godot` | The project: the Compatibility renderer, the autoload, the plugin turned on, no engine logo (`boot_splash`), the icon. No stretch mode (`disabled`). |
| `godot/export_presets.cfg` | The export preset "Web": `variant/thread_support=false`, and `exclude_filter="build/*, web/*"`. See "Never change". |
| `godot/icon.png` | The starter's own icon and splash picture. No Godot logo ships. |
| `godot/build/` | The export's result. Never commit it, nor the editor's work folder `godot/.godot`. |
| `*.gd.uid` beside each script, `icon.png.import` | The editor's ids and import settings. The editor writes them at an import. Commit them; never write an id by hand. |
| `web/` | The Worker and the page's shop. Its own README says how it fits together. |
| `web/looks.json` | The looks: `id`, `name`, `priceUsd`, `change` (`body`, optional `hat` and `hatColor`). A hat is one of the kit's four words: `cap`, `beanie`, `crown`, `tophat`. |
| `web/src/client/` | The page: `main.ts` (the keys over the canvas, the sheets), `pad.ts` (a game controller on those keys and sheets), `admin.ts` (the admin's panel), `godot.ts` (makes the kit's `window.nanoPage` from the game's `window.nanoGodot`). `body.ts` asks the kit for the player's Nanoterra character and hands it to the game (`nano_body.gd` draws it). |
| `web/src/worker/` | The server. See "Never change". The shop, both sign-ins and the admin **are the package's**: these files only set them up on this game's tables and settings. `game.ts` serves the Godot build. |
| `web/src/shared/` | Code for both sides: the looks and the line of state (`looks.ts`), the game's name and its character (`game.ts`), the security headers (`security.ts`), the passkey scheme (`scheme.ts`: the owner's passkeys for `/admin`; set the game's own domain in it once, before the first passkey, then never edit it). |
| `web/scripts/build-godot.mjs` | `npm run godot`: the check of the scripts and the Web export, with one result line. |
| `web/scripts/godot-project.mjs` | Where the Godot project is, seen from `web`. |
| `web/scripts/pixel.mjs` | `npm run pixel`: the median colour of a box of a picture, for the light ("The light in a game of your own"). |
| `web/migrations/` | The database tables. Add a new numbered file; never edit an applied one. |
| `web/public/game/` | A copy of the Godot build (`npm run game` writes it). Never commit it. |
| `web/.gdignore` | An empty file: it keeps the editor from reading the `web` folder as the game's files. Keep it. |

## How to work

There are two builds. **Know which one a change needs before you start.**

| A change to | Needs | Time |
|---|---|---|
| `web/` only (a price, a colour, a sheet, the Worker) | `npm run check` in `web/`, then `npm run deploy` | Under a minute |
| `godot/` (a script, a scene, a project setting) | `npm run godot`, then `npm run game` and `npm run check`, all in `web/` | 5 to 6 seconds for the Godot build on our Mac, then under a minute |

The Godot build, on a computer with Godot 4.8 (the standard build) and its Web export templates (in the editor:
Editor, Manage Export Templates). No editor window is needed:

```sh
cd web
npm run godot                              # the check of the scripts, then the export into <project>/build
npm run godot -- --check                   # the check of the scripts only: 2 to 3 seconds
npm run godot -- --godot "<the program>"   # where the editor's program is
```

**It is done when the last line starts with `WEBBUILD result=Succeeded`** (exit code 0):
`WEBBUILD result=Succeeded scripts=5 seconds=6 build=…`. The program is `--godot`, else the `GODOT` environment
variable, else `/Applications/Godot.app/Contents/MacOS/Godot` on macOS when it is there, else `godot` in the PATH. A
path to a `Godot.app` names the program inside it. A path may have a space in it. The script runs three commands of the editor, each with `--headless --path <project>`:

```sh
Godot --headless --path <project> --import
Godot --headless --path <project> --quit-after 600 res://addons/nano_page/check.tscn
Godot --headless --path <project> --export-release "Web" build/index.html
```

We ran this on macOS (Apple silicon) only. Windows and Linux were not run, nor a build with the project open in the
editor's window.

**Go by the `WEBBUILD` line, never by the engine's own exit code or its "DONE".** An export with a script that does
not compile ends with "DONE" and exit code 0, and the game then stops in the browser. The engine's own
`--check-only --script <file>` is no check for this project either: it does not know the project's autoloads
("Identifier not found: NanoPage"), and it ends with exit code 0 with a fault too. So the build script runs the check
scene: the engine loads every `.gd` file, with the autoloads there as in the game.

**When the check fails.** It prints each fault as the engine says it, with the file and the line, then one line
(exit code 1), and it makes no export:

```
SCRIPT ERROR: Parse Error: Cannot assign a value of type "String" as "int". at: GDScript::reload (res://bad_one.gd:4)
SCRIPT ERROR: Parse Error: Invalid argument for "tell()" function: argument 1 should be "String" but is "int". at: GDScript::reload (res://bad_one.gd:5)
WEBBUILD check=Failed faults=3 seconds=3
```

It finds a fault of a type (`var hop: int = "high"`), a call with the wrong kind of argument and a syntax fault. One
fault can print two lines. It does not run the game: a fault that shows only when the game runs in the browser (a
call to the page that fails) shows only there.

**When nothing ran.** `WEBBUILD result=Failed reason=…` names what is missing: the Godot program, `project.godot`, or
`addons/nano_page/check.tscn`. `WEBBUILD result=Failed errors=…` or `reason=the export wrote no new build` means that
the export failed: read `<project>/build/export.log`. A missing Web export template ends that way; we did not run
that case.

The game's page is the engine's own `index.html`, a file of the export. The Worker changes it as it goes out
(`web/src/worker/game.ts`): the shop's two lines, and a nonce on each inline script and style block. Do not change
the page in `web/public/game`: the next `npm run game` writes over it. The starter has no page template of its own
(`html/custom_html_shell` is empty).

A game that has no computer with Godot can still change the web side: `npm run game -- --from <folder>` takes an
export from another folder.

## Tests

Write a test only when a fault can lose money, lose a player's progress, or open an account. A look, a layout, words,
a sound or a new feature gets no test: play the game and look.

- Before a push or a deploy: `npm run check` in `web/`, then play the path that you changed, one time.
- Add no gate and no browser test script. At most, keep one short script that plays the game.
- After a change to money, sign-in or saved data, one fresh reviewer (a person, or an assistant that did not write the
  change) reads the diff.
- Never delete or weaken a money, sign-in, wallet-key or saved-data test to make a change pass. That holds for a test
  that you add, and for these in `web/test` (with `helpers.ts` and `wallet.ts`):
  - all of `kit.test.ts`, `api.test.ts` and `admin.test.ts` (payments, late payments, owned looks, sessions, and who
    opens `/admin`);
  - all of `purchases.test.ts` (a payment is found after the buyer closed the page; a new migration keeps every
    purchase);
  - all of `nanoterra.test.ts` (Sign in from Nanoterra) and `scheme.test.ts` (the address that a passkey gives; write
    new vectors only when you put your own domain in the scheme, once, before the first passkey);
  - in `page.test.ts`, the cases on the security policy, the security headers and the `/admin` page;
  - in `listing.test.ts`, the cases on the security headers, the creator's address and test mode.
- A change that breaks a test that guards none of the three: delete that test, do not repair it. The other cases of
  `page.test.ts` and `listing.test.ts` (game files, the line of state, the pictures) are of this kind.

## The bridge

One line of text each way. The page's line is the kit's words (`stateLine` in `web/src/shared/looks.ts`):

```
body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0
```

The game says what it shows now, in the same words, with the name `worn` in front:

```
worn body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0
```

- A new fact from the game to the page: `NanoPage.tell("name key=value")` in a game script, and `onGame("name", …)`
  in `web/src/client/main.ts`. At most 200 characters.
- A new fact from the page to the game: a new word in the page's line, and one `NanoPage.word` in a game script. At
  most 255 characters for the whole line. The test of the old line in `web/test/page.test.ts` then fails: delete that
  test ("Tests").
- The signal `NanoPage.changed` calls the game's reader inside the page's own call (`window.nanoPage.set`), not in a
  frame of the engine: the `worn` line changed in the same call. So a game that waits while a sheet is open still
  hears `sheet=0`.
- `NanoPage.color(line, "body")` answers a `Color`, or `null` for a word that is not six hex digits. Hold the answer
  in a `Variant` and test it for `null` (`_read` in `starter_game.gd`).
- `web/test/page.test.ts` reads every `.gd` file of the project and fails when the words of the two sides differ. "In
  a game of your own" says exactly what it looks for.

**How the two halves meet.** The kit's page half looks for `window.nanoPage`, and two of its calls there want an
answer (`body` answers true or false, `motion` answers three numbers). A function that GDScript gives to the page
(`JavaScriptBridge.create_callback`) cannot answer a value: the page gets `null`. So:

1. `nano_page.gd` puts `window.nanoGodot` on the page: the functions `line`, `body` and `pose`, the array `motion`,
   and the numbers `bodyLimit` and `poseLimit`. Then it sends the window event `nano-godot`.
2. `web/src/client/godot.ts` makes the kit's `window.nanoPage` from them (`set`, `body`, `pose`, `motion`) and sends
   the kit's event `nano-page`. Either side may come first.

The game's half uses `JavaScriptBridge.get_interface`, `create_object`, `create_callback` and
`js_buffer_to_packed_byte_array`, and never `eval`.

The body is the second thing on the bridge, and it is a drawing and nothing more. With `GAME.character`
`"nanoterra"` (`web/src/shared/game.ts`), the page gives the kit's character to `window.nanoPage.body` and a pose
each frame to `window.nanoPage.pose`; `nano_body.gd` draws it and the game's own body hides. With `"own"` the page
gives no body. Keep the collider, the speed and every rule the same for every body.

**In the editor there is no page.** `NanoPage.line` stays `""` and `NanoPage.tell` does nothing (the same in any
build that is not for the web). The starter's game then shows its own character with its first colour.

## In a game of your own

The starter is a model. A game that exists already takes these things from the starter's `godot` folder:

| Copy | To | What |
|---|---|---|
| The six files of `addons/nano_page`: `check.gd`, `check.tscn`, `nano_body.gd`, `nano_page.gd`, `plugin.cfg`, `plugin.gd` | `addons/nano_page` in the project | The bridge, the body, the check and the plugin |

The folder in git holds four more files: a `.gd.uid` beside each of its four scripts, the editor's ids of the starter's
scripts. Leave them out. Nothing names them (`check.tscn` names its script by its path), and the first `npm run godot`
writes new ones in the game's project (a lab run on a game of its own saw the four).

And it does three things in the project:

- **The autoload.** Turn the plugin on (Project Settings, Plugins, "Nano Page"), or write the line by hand in
  `project.godot`, as the starter has it:

  ```
  [autoload]

  NanoPage="*res://addons/nano_page/nano_page.gd"
  ```

  The line is all that a game needs. The starter's `project.godot` also turns the plugin on (`[editor_plugins]`); a
  game of your own may leave it off (Project Settings, Plugins then shows "Nano Page" as off, and that is right) or
  turn it on. The plugin works in the editor only: turned on, it writes the same autoload line when the project has
  none, and adds nothing else to the game. Turned off again, it takes the autoload out (`_disable_plugin` in
  `plugin.gd`): write the line again then. We wrote the line by hand. We did not turn the plugin on or off in an
  editor window.
- **The export preset "Web"** (Project, Export, Add, Web), with these settings, as `export_presets.cfg` of the
  starter has them: thread support off (`variant/thread_support=false`), extensions support off, the export path
  `build/index.html`, and "Filters to exclude" `build/*, web/*`. `npm run godot` exports the preset named `Web`
  (`npm run godot -- --preset <name>` for another name) to `build/index.html`: the name `index` matters, the web side
  looks for `index.js`, `index.wasm` and `index.pck`.
- **The Compatibility renderer** (`renderer/rendering_method="gl_compatibility"` in `project.godot`). It is the one
  that we ran in a browser.

**Do not copy** `starter_game.gd` (the example game: read `_ready`, `_read`, `_build_hat`, `_part`, `_show_body` and
`_place_words`, and write the same in the game's own script), `main.tscn`, `project.godot` or `icon.png`.

**No Godot logo while the game loads.** A project's splash picture is Godot's logo until `boot_splash/image` names
another, and the export writes it as `build/index.png` with `boot_splash/show_image=false` too: `npm run game` then
ships the logo (in a lab game: 800 × 600, 21 KB). So set both in `project.godot`, under `[application]`:
`boot_splash/show_image=false`, and `boot_splash/image` to the game's own picture, the one of `config/icon`. An SVG
works: with `boot_splash/image="res://icon.svg"` (a 128 × 128 SVG) the export wrote `index.png` as that picture,
128 × 128, the same file as `index.icon.png`, and `build/export.log` had no error. While the engine loads, the page
shows no picture: the colour of `boot_splash/bg_color` (Godot's dark grey `242424` when the project sets none) and a
progress bar. Not run: an SVG picked in the editor's Project Settings window, and `show_image=true` with an SVG.

**The `web` folder goes inside the Godot project, beside `project.godot`.** It finds the project itself
(`web/scripts/godot-project.mjs`): the folder above it when that folder holds `project.godot`, else `../godot` (the
starter's own layout). `npm run godot` then builds that project into `<project>/build`, `npm run game` takes that
folder, and `test/page.test.ts` reads the project's scripts. Nothing in `web` needs a change for that. We ran it: a
copy of the starter's project with `web` inside (with its `node_modules`), in a folder with a space in its name,
built in 5 seconds, its pack stayed 22 KB, and all 226 tests passed.

**Keep `web/.gdignore`.** The editor reads every folder of a project as the game's files, and imports each picture
in it. A folder with a file named `.gdignore` is left out. `web` has one, and `npm run godot` writes one into
`build`. Without them the editor would import the pictures of `web/node_modules` and of the build. The export preset
leaves both folders out of the pack too (`exclude_filter`).

**A game whose reader is in a scene made in the editor.** Three things follow from how the starter does it:

- **Where the reader goes.** `NanoPage.changed.connect(_read)` and the first `_read(NanoPage.line)` come after the
  game has made its character (the end of `_ready` in the starter). The reader tells the `worn` line, so
  `<html data-game-worn>` then means that the character is there. The autoload is ready before any scene's `_ready`.
- **The hat and the body.** `NanoBody.make` needs the node of the game's character. A hat hangs on the head that
  shows (`_show_body`).
- **A game that asks for held keys lets go of them when `sheet=1` comes.** A sheet takes the focus from the canvas,
  so the key-up of a key that is down then never reaches the engine: a game that asks `Input.is_physical_key_pressed`,
  `Input.get_axis` or `Input.is_action_pressed` walks on by itself after the sheet closes. Call
  `NanoPage.release_keys()` in the reader when `sheet=1` comes, forget a held touch there (the game keeps its own),
  and take no key-down and no touch while the sheet is open. `release_keys` sends a key-up for each key of the
  project's actions (`Input.parse_input_event` with an `InputEventKey`: `pressed` false, `keycode`,
  `physical_keycode` and `key_label` set) and lets go of every action (`Input.action_release`). It sends the key-ups
  at once (`Input.flush_buffered_events`), so a script that keeps its own flag for a key (from `_input`) hears them
  too. Give it the keys that the game asks for by name and that no action of the Input Map has:

  ```gdscript
  if sheet and not _sheet:   # in the reader: a sheet opens now
  	NanoPage.release_keys([KEY_W, KEY_A, KEY_S, KEY_D])
  	_touch_target = null   # the game's own held touch
  ```

  We ran it in headless Chrome with a walk added to the starter's game for the test (A and D by
  `Input.is_physical_key_pressed`, the arrows by `Input.get_axis("ui_left", "ui_right")`): a key held, Shop, the key
  let go in the sheet, the sheet closed. Without `release_keys` the character walked on by itself, with D and with
  the right arrow; with it, the character stood still for the 2 seconds that we watched, and the keys walked again at
  the next press. **The list matters.** Godot's own actions hold 35 keys on the web, among them the letters A, C, D,
  E, F, G, H, L, M, O, U, V, W, X, Y and Z (with Ctrl, for text fields and the editor), and not S, I, K or the
  others: D let go with `release_keys()` alone for that reason. A walk on I went on by itself after
  `release_keys()`, and stood still after `release_keys([KEY_I])`. The starter's own game asks for no held key: its
  `_read` calls `release_keys()` as the model, and `_process` clears its one wish to hop while a sheet is open.

**A game that runs in more than one script pauses with Godot's own pause.** The starter's game waits in its one
`_process`. A game with a `Timer`, or with a character that moves in a script of its own, can pause the whole tree from
the reader: `get_tree().paused` stops `_process`, `_physics_process`, the input calls (Godot's page "Pausing games")
and each `Timer` of every node with the default `process_mode`. The reader still hears `sheet=0`: the page calls
`NanoPage` through the bridge, not in a frame, `nano_page.gd` has no `_process`, and a pause does not stop the signal
`changed`. A pause keeps a held key held, so keep `release_keys` and the forgotten touch, and call `release_keys`
before the pause: a paused script hears no input, so a key-up sent after it never reaches a script that keeps its own
flag for that key. A `NanoBody` (the Nanoterra character) draws in its own `_process`, from the motion that the game
gave it last. So when `sheet=1` comes, give it `process_mode = Node.PROCESS_MODE_ALWAYS` (else a shirt worn in the Shop
shows only when the sheet closes) and tell it that the character stands still (`moves` with both speeds 0: else it
walks on the spot behind the sheet), and give it `Node.PROCESS_MODE_INHERIT` again when the sheet closes (else it walks
on the spot in the game's own pause too). A game with a pause menu of its own (one that sets `get_tree().paused`) gets
its own pause back when the sheet closes:

```gdscript
var _paused_before := false   # with the script's other variables

if sheet and not _sheet:   # in the reader: a sheet opens now
	NanoPage.release_keys([KEY_W, KEY_A, KEY_S, KEY_D])   # before the pause
	_paused_before = get_tree().paused   # the game's own pause menu may be open
	get_tree().paused = true
	_nano_body.process_mode = Node.PROCESS_MODE_ALWAYS   # with the Nanoterra character only
	_nano_body.moves(0.0, false, 0.0)
elif _sheet and not sheet:   # the sheet closed: the game that the player paused stays paused
	get_tree().paused = _paused_before
	_nano_body.process_mode = Node.PROCESS_MODE_INHERIT   # with the Nanoterra character only
```

We ran it in headless Chrome at 1440 × 900, in a lab game whose clock is a `Timer` and whose character walks in its
own `_physics_process` (S by `Input.is_physical_key_pressed`): S held, the Shop opened, S held 2.5 seconds more and let
go in the sheet. While the sheet was open the clock stood still (43.19 seconds left) and so did the character; after
the Shop closed the clock went on (2.9 seconds in 3), the character stood still, and D with no click walked. Without
`release_keys` the character walked on to the field's edge. With the game paused by a key of its own, the Shop opened
and closed and the game stayed paused until that key came again. With S kept in a flag of the character's own script
(from `_input`), the character walked on to the field's edge after the Shop closed while `release_keys` left its key-ups
for the engine's next frame (the tree was paused by then); since it sends them at once, it stood still (two runs). In
the starter's game with this pause, the body of a look worn in the Shop came 2.8 seconds after the game's `worn` line,
when the sheet closed; with `PROCESS_MODE_ALWAYS` on the `NanoBody`, 9 ms after it. With a walk added for the test (D),
D held, the Shop opened and D let go in it: with `PROCESS_MODE_ALWAYS` for good, the body walked on the spot behind the
sheet, and again in the game's own pause with D held; with the code above it stood still in both, and the worn look's
body came 16 ms after the `worn` line. The starter's own route (`_process` waits, no tree pause) walked on the spot
behind the sheet too, until `_read` told the body that it stands still.

**What `test/page.test.ts` asks of the game's scripts.** It does not run them. It reads every `.gd` file of the
project as one text (any folder; a folder with a `.gdignore` file, a folder whose name starts with a dot, and
`node_modules` are left out), and it looks for pieces of text. A quotation mark below is either kind: `'` or `"`.

1. Each of the eight words of the page's line and of the hats, as a whole text of its own between two quotation
   marks of one kind: `"body"`, `"hat"`, `"hatcolor"`, `"sheet"`, `"cap"`, `"beanie"`, `"crown"`, `"tophat"`.
2. The `worn` line, as four pieces in this order: `worn body=` right after a quotation mark; then ` hat=`, then
   ` hatcolor=`, then ` sheet=`, each with its one space in front, and each right after a quotation mark or right
   after a format word (`%s` or `%d`). So a line joined with `+` passes (the starter's line in `_read`:
   `"worn body=" + a + " hat=" + b + … " hatcolor=" + c … + " sheet=" + d`), and so does one format string
   (`"worn body=%s hat=%s hatcolor=%s sheet=%d" % […]`). A line built another way fails: from words with no space in
   front, or with the keys in another order.
3. The names of the bridge: `nanoGodot`, and `nano-game` and `nano-godot` between quotation marks; and the six lines
   `hooks.line = `, `hooks.body = `, `hooks.pose = `, `hooks.motion = `, `hooks.bodyLimit = ` and
   `hooks.poseLimit = `. The copied `nano_page.gd` has them all.

`nano_page.gd` holds none of the pieces of 1 and 2 as the test wants them: the game's own script must. A game with no
bridge code fails all three. These cases only read the source: when your game works and one of
them fails, delete that case ("Tests").

**What a build writes into a project.** `npm run godot` writes `build/` (the export, `.gdignore` and `export.log`).
The editor writes `.godot/` (its work folder; it makes it again when it is gone), a `.gd.uid` file beside each script
that had none, and a `.import` file beside each picture. Keep `.godot/` and `build/` out of git (`godot/.gitignore`
has both); commit the `.uid` and `.import` files. The `web` folder has a `.gitignore` of its own for its files, the
copy of the build (`web/public/game`) among them.

## A game controller

Two programs read the same controller: the engine in play, and the page (the kit's `listenPad`, `web/src/client/pad.ts`)
for its keys and its sheets.

- **In the game**, use Godot's own input, as `starter_game.gd` does:

  ```gdscript
  elif event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_A:
  ```

  The names are by place: `JOY_BUTTON_A` is the lower button (A on an Xbox pad, the cross on a PlayStation one). An
  action of the Input Map with a joypad button should work too; we did not try one, and we tried no stick in the game.
- **While the page's line says `sheet=1`, act on no button and no stick.** The engine still reads the controller then:
  the player moves the focus with it. The starter's `_process` waits, and forgets a press that came in the wait.
- **The press that closes a sheet is not the game's.** The engine hears it too, a few frames after the page. So the
  page says `sheet=0` only when the button is up again, and a tenth of a second later (the kit's `gameWaits()`, which
  `main.ts` sends to the game). The game needs no check of its own. Keep it: without it, the A on the Shop's close key
  also made the character hop.
- **`Start` is the page's.** It opens the keys at the top, and the game waits (`sheet=1`). Give it no use in the game.
- **A screen that you add over the game is a sheet too.** Call `sheetOpened({ root, back })` of
  `@nano133/nanoterra/input` when it shows, and the function that it gives when it goes. Then a controller moves in
  it, B closes it, and the game waits: the page counts the sheets (`sheetsOpen`), and no flag of yours is needed.
- A browser shows a controller to a page only after a press on it. Say "press a button", never "move the stick".

## The player's character

With `character: "nanoterra"` in `web/src/shared/game.ts`, the page builds the nano133 kit's character (the one a
player has on Nanoterra, or the kit's first body) and the game draws it. `web/src/client/body.ts` starts it in the
page; `nano_page.gd` takes the bytes (`body_bytes`, `pose`); `nano_body.gd` draws them. With `character: "own"` the
page builds no body, and a `NanoBody` in the game never shows.

- **`NanoBody.make(parent, height)`** makes a node `NanoBody` under `parent`. Under it: `Bones` (a `Skeleton3D`) with
  `Drawn` (a `MeshInstance3D`, hidden until the page gives a body), and two empty nodes, `Head` and `Hand`. It answers
  the `NanoBody`. It needs no material from the game: it makes its own `StandardMaterial3D`, with the colours of the
  vertices as the paint (`vertex_color_use_as_albedo`, `vertex_color_is_srgb`).
  - `height`: the height that the kit's first body must have, in the units of `parent` (the node's own space, before
    that node's own scale). The script sizes the `NanoBody` node for it (the node's scale is `height` over the body's
    own height). The starter gives 2.17, the height of its own character; its `Character` node has a scale of 1, so
    that is the height on the screen too. For a character node with a scale, divide the world height by that scale.
    We did not run a character node with a scale in Godot.
- **`shown_changed(shown)`** (a signal) and **`shown`**: `shown_changed` comes with `true` when the page's body comes
  on the screen, and with `false` when a later body is refused. Before the first body `shown` is `false` and no
  signal comes: show the game's own character until `true`. The body also tells the page
  (`body ok=1 toon=<vertices> ink=0 bones=<count>`, or `body ok=0 toon=0 ink=0 bones=0`), and the page keeps the
  newest on `<html data-game-body>`. We saw both: `ok=1 toon=10596 bones=28` for the kit's first body, and after a
  body that was not one (`ok=0`) the game's own character showed again, with the hat on its own head.
- **`moves(speed, in_air, speed_up)`**: call it each frame. For a character that moves in the physics step, measure the
  speeds and call it in `_physics_process`. The speed over the ground and the speed upward, in the
  units of `parent` a second (the units of `height`, not heights a second: metres a second for most games; for a
  character node with a scale, divide the world speed by that scale, as for `height`), and whether the character is
  in the air. `moves` divides both speeds by the `NanoBody` node's scale, which turns them into the body's own units
  (metres of the kit's character), and they go to the page, for the kit's walk. A lab game with
  `NanoBody.make(player, 1.75)` and a walk of 5 metres a second sent 6.54 (`window.nanoGodot.motion[0]`): the kit's
  first body is 2.29 tall in its own units, so the node's scale is 1.75 / 2.29, and 5 / 0.764 is 6.54.
  A game with no jump gives `false` and `0.0`. The page goes on with the motion that it got last: when `sheet=1` comes,
  tell it once that the character stands still (both speeds 0), as `_read` in `starter_game.gd` does, else a body that
  walked walks on the spot behind the sheet. A game that pauses the tree for a sheet: "In a game of your own".
- **`head`**: a node at the middle of the head, with the head's turn and size. A hat hangs on it.
- **`hand`**: a node at the right hand's grip. It moves only when `body.ts` asks for the frame
  (`frames: ["hand"]` in `startBody`); the starter does not, so there it stays at the `NanoBody` node's own place.
  We did not run it with the frame.
- **Which way it faces.** The kit's character faces +z of the `NanoBody` node. The starter's own character faces +z
  too (its eyes are at z = 0.45 of its head), so `starter_game.gd` turns nothing. Many Godot characters face -z: turn
  the `NanoBody` node for those (`rotation.y = PI`).
- **How the game's own character hides.** `_show_body` in `starter_game.gd` hides each `MeshInstance3D` of the own
  character (`_own_parts`, a list made before the hat and the `NanoBody` exist). It does not hide the character's
  node: the `NanoBody` node is a child of that node, and so is the hat.
- **The hat's size.** The starter's hats are made for a head that is a ball of size 1. The kit's head is 0.84 wide.
  `head` grows with the body's height (`NanoBody` sizes its whole node), so 0.84 is right at any height. `_show_body`
  moves the hat's root under `head` with no offset, at size 0.84, and puts it back under the game's own head at size
  1 when the body goes.
- **`head` in `body.ts`.** The kit puts the head's frame at the top of the head by default (`lift`, 0.3). The starter
  gives `head: { lift: 0 }`: the middle of the head, because its hats are made round the middle. `ink: false` is
  there because the body's material draws no ink line. A change in `body.ts` needs the web side's build only, not a
  Godot build.
- **How it is drawn.** The mesh has two bones a vertex (`ARRAY_BONES`, `ARRAY_WEIGHTS`), a `Skeleton3D` with one bone
  for each of the page's and a `Skin` with no move. Each frame the script sets one pose a bone
  (`set_bone_pose`), and the graphics card moves the vertices. The page's triangles are the other way round from
  Godot's front side, so `_load` changes the places of the second and the third vertex of each triangle. The mesh
  has a `custom_aabb` that holds every pose, so that the camera never drops the body.

A body is a drawing and nothing more. Keep the collider, the speed and every rule the same for every body. The limits
are 96 bones and 90,000 vertices. The kit's first body has 10,596 vertices and 28 bones.

## Never change

- **The money path.** `web/src/worker` sets up the kit's shop on this game's tables. The server decides every price
  and what a player owns. Never let a line of the bridge, or anything from the page, say that something is paid.
- **A look changes how the character looks, and nothing else.** Anyone can type the page's line in the console.
- **Test mode.** `TEST_MODE` is `"on"` and `RECEIVE_ADDRESS` is an example address until the creator sets their own.
  Never turn test mode off for them, and never put an address in that they did not give you.
- **No seed, no secret words, no private key**, in any file or any chat. The game needs none. The two values named
  `seed` in `web/test/scheme.test.ts` are not one: they are the fixed test vectors of the passkey scheme, the same in
  the public starters (`web/README.md`, "Put it online").
- **The Nanoterra secret.** "Connect my game" keeps it in D1 (`meta`, row `nanoterra-pair`); set by hand it is a Cloudflare
  secret. Never print, show or copy it, and never log `env` after `withNanoterraPair`. That call comes before anything
  reads the two settings (`web/src/worker/index.ts`): keep it so.
- **The money, sign-in, wallet-key and saved-data tests.** Never delete or weaken one to make a change pass
  ("Tests", above). The kit's
  suites are the kit's rules about money and sign-in.
- **Never call `JavaScriptBridge.eval`.** It makes code from text, and the page's security policy refuses that: the
  call needs `'unsafe-eval'`. Reach the page as `nano_page.gd` does (`get_interface`, `create_object`,
  `create_callback`).
- **The security policy has no `'unsafe-eval'` and no `'unsafe-inline'`** (`web/src/shared/security.ts`). Never add
  one to make an error go away: find what makes the function or the inline block. `'wasm-unsafe-eval'` is there
  because the engine is WebAssembly: keep it.
- **`variant/thread_support=false`** in `godot/export_presets.cfg`. A build with threads needs a page that is
  cross-origin isolated (two more headers), and such a page cannot show a frame of another site, as the kit's person
  check (Turnstile). We did not run a build with threads.
- **The names of the hooks in `nano_page.gd`** (`line`, `body`, `pose`, `motion`, `bodyLimit`, `poseLimit`).
  `web/src/client/godot.ts` reads exactly these. Never name one `set`: `LEARNED.md` says why.
- **`web/.gdignore`**, and the `exclude_filter` of the export preset.

## Before you say that it works

Run `npm run check` in `web/`. Then play the changed path one time in a browser, at a phone's size first. When the
change reaches them, see that the keys "Shop" and "Sign in" show, that "Shop" opens the looks, and that a look with a
Wear key changes the character. `<html data-game-worn>` holds what the game says that it shows, and
`<html data-game-body>` holds whether the game took the page's body. Wait for `data-game-worn` before a picture
(`web/README.md`, "For a browser that a program drives"). `web/README.md`, "Try a look on this computer", makes a test player. A hat that no look of
`looks.json` uses still needs a look: type the page's line in the browser's console, as the same part of
`web/README.md` shows. Look at a picture of the first screen too, before any look is worn: `"ok":1` alone does not
prove that the body shows.

The page's keys ("Test mode", "Shop", "Sign in") sit at the top right, over the game. **Check that they cover none
of the game's own words** (a score, a clock), at a phone's width (390) and at a desktop's. A game that draws words
in the top right corner, or across the top of a narrow screen, must move them in its scripts: that needs a Godot
build, so look before the build. The keys reach 58 page pixels down (`web/src/client/style.css`: 10 from the top, and
48 tall): start the game's words 70 page pixels down or more. For a signed-in player the third key shows the address
and is wider: at a phone's width the keys then go from the left edge to 10 pixels from the right one (for a visitor
they start at 103 of 390), so move the words at the top left too.

**Place the words from the script, with `NanoPage.page_to_viewport`.** The engine does not count page pixels: a
`Control`'s place is in the viewport's pixels, and one page pixel is a different number of them on each screen (the
table). `NanoPage.page_to_viewport(point)` turns a point of the page (CSS pixels from its top left corner) into a
point of the game's main viewport at the window's size now, for the stretch modes `disabled` and `canvas_items` (with
`expand` or `keep`). A size, such as a font's, is the difference of two points. The window's size changes (a phone
turns), so place the words again then. The starter's `_place_words` puts its words 70 page pixels down, 10 from the
right edge and 20 page pixels tall on every screen. It does so in a web build only (`OS.has_feature("web")`): the
editor has no page keys, so move nothing there. **Size words in page pixels too**: make the letters at least 14 page
pixels tall, or they are a few pixels on a phone (the starter's are 20). For a game's score:

```gdscript
func _place_words() -> void:   # in _ready: _place_words(), then get_viewport().size_changed.connect(_place_words)
	# 70 page pixels down, in the viewport's pixels. Below 0 the point is in a black bar of "keep": the top, then.
	var top := maxf(0.0, NanoPage.page_to_viewport(Vector2(0, 70)).y)
	var score: Control = $HUD/Score
	var tall := score.offset_bottom - score.offset_top   # its height: it keeps it
	score.offset_top = top
	score.offset_bottom = top + tall
```

This is for a `Control` whose top and bottom anchors are both at the top of the screen (the editor's Top Left, Center
Top and Top Right): its top and its bottom move together, and it keeps its height. A `Label` whose `offset_bottom` is
then smaller than its `offset_top` gets its smallest height, from the top down. We ran the snippet in a lab game
(`canvas_items`, `expand`, 1152 × 648) on two `Label`s with `offset_bottom` 12 and 52: at 1440 × 900 both tops went to
56 viewport pixels, 70 page pixels, and the letters showed from 80 to 108 page pixels down; at 390 × 844 the tops went
to 206.8 viewport pixels, 70 page pixels, and the letters showed from 73 to 79. The keys end at 58. The clock kept its
height (40). `offset_top` alone showed the words at the same place in that game, with the clock at its smallest height
(39).

| Stretch mode (`window/stretch/`) | Screen (page pixels) | Viewport pixels for one page pixel | 70 page pixels down is |
|---|---|---|---|
| `disabled` (the starter's) | any, with `devicePixelRatio` 1 | 1 | 70 |
| `disabled` | 390 × 844 with `devicePixelRatio` 3, as a phone | 3 | 210 |
| `canvas_items`, `expand`, 1152 × 648 | 1440 × 900 | 0.8 | 56 |
| `canvas_items`, `expand`, 1152 × 648 | 390 × 844 | 2.95 | 207 |
| `canvas_items`, `keep`, 1152 × 648 | 1440 × 900: a black bar 45 page pixels tall at the top | 0.8 | 20 |
| `canvas_items`, `keep`, 1152 × 648 | 390 × 844: a black bar 313 page pixels tall at the top | 2.95 | below 0, in the bar |

How we know. A test page of Godot 4.8 in headless Chrome, at these screens and at `devicePixelRatio` 1, 2 and 3: on
the web `DisplayServer.window_get_size()` is the canvas in device pixels (the page's size times `devicePixelRatio`),
`DisplayServer.screen_get_scale()` is `devicePixelRatio`, and the viewport's `get_screen_transform()` holds the
stretch and the black bars. Bars that the function placed from page pixel 58 to 70 showed from 58 to 70 in the
pictures (with `canvas_items`, at most one device pixel higher), and a click on a point of the page reached the game's
`_input` at the point that the function gives. The starter's words: the keys end at 58 page pixels, and the letters of
"Hops" show from about 78 to 97, not covered, at 1440 × 900, 390 × 844 and 390 × 844 with `devicePixelRatio` 3, for a
visitor and for a signed-in player. The same in a copy of the starter built with `canvas_items` and `expand`, also
after the window changed from 1440 × 900 to 390 × 844; with `keep` the words started at the top of the game, under the
bar. Not run: a real phone, Safari, a phone's notch (the keys then sit lower, by `env(safe-area-inset-top)`), the
stretch mode `viewport`, and words inside a `SubViewport`.

**A narrow screen and the camera.** A `Camera3D`'s `fov` is the view from the top of the screen to the bottom (its
Keep Aspect is Keep Height by default), so on an upright phone a 3D view is narrow. `_fit_camera` in `starter_game.gd`
opens the view wider on a narrow screen. Its numbers are for the starter's camera: `CAMERA_FOV` 45 (the camera's own
view), `FIT_ASPECT` 1.394 (the screen's width over its height below which the view opens wider: at 1.394 a camera of
45 sees 60 degrees across) and `FOV_LIMIT` 80. In a game of your own, `CAMERA_FOV` is the
game's camera's own `fov` (75 when nobody changed it), so that the view never gets narrower than the game's own, and
`FIT_ASPECT` is the screen that the game was made for (with a stretch mode, the viewport's width over its height:
1152/648 = 1.78). The starter's 45 in a game with a camera of 60 would make its desktop view narrower. A lab run with
a camera of 60 and 1152/648 reached 80 on a 390 × 844 phone, and its field was still not whole across: the limit wins.
A camera with Keep Width keeps its width already, and needs none of this. With a `FIT_ASPECT` above 1.6, a 16:10
desktop screen is below it too, so its view also opens wider.

The starter's hats (`_build_hat` in `starter_game.gd`) are made for a character whose face is at +z: the cap's brim
is at z = 0.5. Turn them for a character that faces another way. From a high camera the cap's brim covers the face:
look at each hat from the game's own camera.

**The light.** The web build draws with the Compatibility renderer. It draws a light with shadows in a pass of its
own and adds it to the rest in sRGB space, not in linear space (Godot's page "Lights and shadows";
godotengine/godot#90259, open), so a side that faces the sun comes out far too light. In the starter a sun of energy
1 made the island's green `6fbf73` near `b3ffb9`, and a sun of 0.25 still `7ddc82`. The starter has the sky's own
light at 0.4 (`ambient_light_energy`), Godot's default tonemap (Linear) and the sun at 0.12 (`light_energy`). In a
1440 × 900 picture a side that faces the sun then has about its paint's colour, within 10 on each channel: the island
`6bc070`, the head `ffd9b3` as `ffdbb3`, the body `4aa8ff` as `41a0f8`. No value makes every side right: a side at a
low angle to the sun stays lighter. The starter's editor draws with Compatibility too, so the starter needs no more.

**The light in a game of your own.** An editor in Forward+ (Godot's default for a new project) has neither fault, so
change the light only in the browser's renderer. There, with a tonemap other than Linear, the light of a sky also goes
through the tonemap twice (read in the engine's source: the sky's radiance map is drawn with the tonemap on). So:

```gdscript
	# In _ready. Here the WorldEnvironment and the DirectionalLight3D with shadows are children of this node.
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		var env: Environment = ($WorldEnvironment as WorldEnvironment).environment
		env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
		var sun: DirectionalLight3D = $DirectionalLight3D
		sun.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY   # the sky keeps the whole sun
		var lit: DirectionalLight3D = sun.duplicate()
		lit.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY   # this one lights the scene
		lit.light_energy = sun.light_energy * 0.25   # the part: find it by pictures
		sun.add_sibling.call_deferred(lit)   # beside the sun, under the same parent: it shines the same way
```

Leave the ambient light as it is. Find the part by pictures: build, take a 1440 × 900 picture, and read the median
colour of a 10 × 10 box on a sunlit side of one plain paint that shows most (often the ground; for a texture, put a
plain grey box there while you measure, and take it out before the last build). In `web/`,
`npm run pixel -- <picture.png> <x> <y>` reads it: one line, `PIXEL x=1000 y=500 size=10 median=539d53` (the box's
top left corner at x, y, in the picture's pixels; a fourth number is another size). It needs no image tool: Node
reads the picture (a browser's PNG, 8 bits a channel, RGB or RGBA). Change the part by 0.05 until that colour is
within 10 of its paint on each channel. A lab game with a sky, the Filmic tonemap and a sun of energy 1 with shadows
came to 0.33: its grass `5c9e4d` showed `a9ffa3` before and `55a155` after. Its editor keeps its own look, which with
Filmic is lighter than the paint (calculated, not seen). A glow brighter than 1 (an emission's colour times its
`emission_energy_multiplier`) draws white in the web build: a lab game's yellow fireflies of emission 3 were white dots
(`ffffff`), with its Filmic before the fix and with Linear after it. Not tested: more than one light with shadows, an
`OmniLight3D` or a `SpotLight3D` with shadows, the ACES and AgX tonemaps, a `PhysicalSkyMaterial`, a sun that a script
changes while the game runs (the duplicate does not follow it), Safari, Firefox and a phone. Look at a picture after a
change to a light.

**The engine hears a key only while its canvas has the focus.** Godot's page gives the canvas the focus at the start
(`html/focus_canvas_on_start=true` in the export preset): the space bar hopped with no click. A sheet of the page
takes the focus; when it closes, the page gives the focus to the key that opened it, and the space bar would then
press that key. So `starter_game.gd` calls `NanoPage.focus_game()` one frame after it reads `sheet=0`
(`get_tree().process_frame.connect(NanoPage.focus_game, CONNECT_ONE_SHOT)`: the same call in the reader itself comes
too early, because the page moves the focus after it). We saw: the focus back on the canvas, the space bar hopped,
and the Shop stayed closed. Check it with the keyboard alone: load the page, press the game's key with no click; open
the Shop, close it, press the key again.

Say what you checked and what you did not. This starter was checked in headless Chrome (software WebGL) at four
screen sizes, on our own computer and on a live `workers.dev` address in test mode, and its controller with a stand-in in
Chrome and in Playwright's WebKit. It was not checked on a real phone, with a real controller, in Safari itself or Firefox,
with a sound, or with a real payment: do not tell the creator that those work.
