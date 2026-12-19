# What went wrong, and each fix

Each line is a fault that we met while we built this starter (Godot 4.8, December 2026), with its cause and its fix.
Read it before a change to the page, the bridge or the build.

## The page and the game

| What we saw | Cause | Fix |
|---|---|---|
| The kit's `window.nanoPage` cannot be made in GDScript alone: the page gets `null` from a function of the game that answers `true`. | A function that GDScript gives to the page (`JavaScriptBridge.create_callback`) cannot answer a value. The kit asks for two answers: `body` (true or false) and `motion` (three numbers). | The game puts its functions on `window.nanoGodot`, with `motion` as an array that the game writes into, and sends `nano-godot`. The page's own script makes `window.nanoPage` from them (`web/src/client/godot.ts`). |
| A script does not compile: "Cannot assign a new value to a constant", at the line `hooks.set = …`. | `hooks` is a `JavaScriptObject`, and `set` is a method of every Godot object. GDScript reads `hooks.set` as that method. | The add-on names its hook `line`, and `godot.ts` gives the kit its `set`. Never name a hook `set`. We did not try the other method names of a Godot object (`get`, `call`): avoid them too. |
| `hooks.set("set", …)` compiles, and the page then has no `set` ("p.set is not a function"). | That call is Godot's own `Object.set`. It put nothing on the page's object. | The same: another name. (`Object.defineProperty` of the page, through `get_interface("Object")`, did define it. The add-on does not need it.) |
| The engine's check says: "The function signature doesn't match the parent. Parent signature is `_set(StringName, Variant) -> bool`". | A function of the game was named `_set`. Every Godot object has a `_set` of its own. | Another name (`_heard` in `nano_page.gd`). The same holds for `_get`. |
| The colours are far too bright: the island's green `6fbf73` comes out near `a8ffa9`. | With the Compatibility renderer, a `DirectionalLight3D` of energy 1 lit a side that faces it about three times as bright as the paint. | The sky's own light at 0.4 and the sun at 0.25 (`starter_game.gd`). A sunlit side then has the paint's own colour. |
| (Not seen as a fault: the first try was right.) The body from the page could be inside out. | The page's triangles are the other way round from Godot's front side (the page's space is the other hand's). | `_load` in `nano_body.gd` changes the places of the second and the third vertex of each triangle. Look at a picture after a change there. |
| (Not seen: kept from happening.) The page's security policy would stop a call of `JavaScriptBridge.eval`. | `eval` makes code from text. The policy has no `'unsafe-eval'`, and it must have none. | The add-on reaches the page with `get_interface`, `create_object` and `create_callback`. They ran under the policy with no error. |
| (Not seen: kept from happening.) The game's first screen and its icon would be Godot's logo. | A new project's splash picture and icon are the engine's. The export writes them as `index.png` and `index.icon.png`. | `boot_splash/show_image=false`, and `boot_splash/image` and `config/icon` are the starter's own `icon.png` (`godot/project.godot`). |
| (Not seen as a fault: the first try was right.) On an upright phone the island would not fit across the screen. | The camera's field of view is the vertical one. A narrow screen then shows a narrow piece of the scene. | `_fit_camera` in `starter_game.gd` opens the view wider on a narrow screen, to 80 degrees at most. Its numbers are for the starter's camera of 45 degrees (`CAMERA_FOV`, `FIT_ASPECT`): a game with another camera puts its own there (`AGENTS.md`, "A narrow screen and the camera"). With the starter's 45 as the lower limit, a camera of 60 would get narrower on a desktop. |
| (Not seen as a fault: the first try was right.) After the Shop closes, the space bar would open the Shop again. | A sheet takes the focus, and when it closes the page gives the focus to the key that opened it. | The game takes the focus one frame after it reads `sheet=0` (`NanoPage.focus_game()`, by `get_tree().process_frame`, one shot). At the start Godot's page gives the canvas the focus itself (`html/focus_canvas_on_start=true`). |
| The page's keys (Test mode, Shop, Sign in) can cover a game's own words: a clock at the top right, and on a phone the whole top line. (Seen in the other starters. In a lab run on a Godot game, words moved by one fixed number, 210 viewport pixels, sat 71 page pixels down on a phone and 262 on a desktop.) | The page draws its keys over the canvas, at the top right, 58 page pixels down; for a signed-in player the third key is wide. A `Control`'s place is in the viewport's pixels, and one page pixel is 1 of them, 3 of them (a phone's `devicePixelRatio`), 0.8 or 2.95 (`canvas_items` with a 1152 × 648 viewport), by the screen and the stretch mode. The old way to find that number (the visible rect over `window.innerHeight`) needed the visible rect, which the page cannot read. | Place the words from the script with `NanoPage.page_to_viewport` (a point of the page in the viewport's pixels), 70 page pixels down or more, and again when the window's size changes: the starter's `_place_words` (`AGENTS.md`, "Before you say that it works"). It needs a Godot build, so look before the build. |
| (Not seen here: the web side had the fix already.) The keys "Shop" and "Sign in" can show before the game does. | The shop's script is ready before the engine's first frame. | The keys show when the game's half of the bridge is on the page (`whenGameIsThere` sets `<html data-game-there>`; `web/src/client/style.css`). |

## The build

| What we saw | Cause | Fix |
|---|---|---|
| An export with a script that does not compile ends with "DONE" and exit code 0. The game then stops in the browser, with "SCRIPT ERROR: Parse Error" in the console. | The export packs the scripts and does not compile them. | `npm run godot` checks the scripts before the export, and prints one `WEBBUILD` line (`web/scripts/build-godot.mjs`). Go by that line. |
| The engine's own check, `--check-only --script <file>`, says "Identifier not found: NanoPage" for a good script, and ends with exit code 0 for a bad one. | That check loads one script with no project round it: the autoloads are not there. Its exit code does not tell a fault. | The check is a scene of the project (`addons/nano_page/check.tscn`): the engine starts it as a game, with the autoloads, and it loads every `.gd` file. The build script counts the "SCRIPT ERROR" lines and reads the scene's own count. |
| The engine, `index.wasm`, is 32.0 MB. One file of a Worker's static files may be 25 MiB at most. | The Web export template holds the whole engine in one file. | `npm run game` packs it with Brotli (`index.wasm.br`, 7.7 MB), and the Worker answers `/index.wasm` with `Content-Encoding: br` and the type `application/wasm` (`web/src/worker/game.ts`). |
| (Not seen: kept from happening.) The editor would import the pictures of `web/node_modules` and of the build, and pack them into the game. | The editor reads every folder of a project as the game's files. | A file `.gdignore` in `web` and in `build` (the build script writes that one), and `exclude_filter="build/*, web/*"` in the export preset. With `web` and its `node_modules` inside a project, the build took 5 seconds and the pack stayed 22 KB. |
| `npm install` (npm 11.19) warns about install scripts: `3 packages have install scripts not yet covered by allowScripts:`, then a line for each, as `workerd@1.20261006.1 (postinstall: node install.js)` (esbuild and workerd; fsevents on a Mac). npm 11.9 prints no such warning. | npm's new rule for install scripts: a project lists the packages whose scripts may run in `allowScripts` in its `package.json`, and this one has no list. The first line says that; each other line names a package and its script (`postinstall`: it runs after the package is in place). With npm 11.19 the scripts still ran (esbuild's and workerd's put their programs in place), though npm's help page says that such scripts are blocked. | None: the check, the local server and the tests ran. Do not run `npm install-scripts approve` or `deny`: each writes `allowScripts` into `package.json`. |

## Cloudflare

| What we saw | Cause | Fix |
|---|---|---|
| (Not seen: kept from happening.) The deploy ends with a red error about cron triggers (code 10072). | The Workers Free plan gives an account 5 timed jobs. | `"crons": []` in `web/wrangler.jsonc`; payments are found while the pay screen is open, and by "Check payments" in the admin. |

This starter was not put online yet: every other line about Cloudflare in `web/README.md` is from the other starters,
whose web side is the same code.

## Not checked

A real phone, Safari, Firefox, a real payment, and a build on Windows or Linux. The checks ran in headless Chrome
with software WebGL at four screen sizes (phone upright and on its side, tablet, desktop), on a Mac: on the local
server, and on a live `workers.dev` address in test mode.
Also not checked: sound (the starter has none: the export's two audio worklet files were never used with a sound),
the frame rate on a real device, a build with the project open in the editor's window, the plugin turned on in an
editor window (the starter's `project.godot` lists the autoload by hand), a Godot version other than 4.8, a build
with threads, a second `.pck` file, and a sign-in to the admin with a wallet, a passkey or a Nanoterra account.
