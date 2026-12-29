# The web side of the nano133 Godot starter

A Cloudflare Worker that serves a Godot web build and sells looks for Nano (XNO) with the nano133 kit
(`@nano133/nanoterra`). The money goes straight from the player's wallet to the creator's address. The server holds no
key.

It starts in **test mode**: every pay screen says "TEST MODE: DO NOT PAY", and no real address is shown.

This folder is nearly the same code as the web side of the nano133 Cocos Creator, Unity and Unreal starters. What is
its own: how the Worker serves the build (`src/worker/game.ts`), the page's side of the Godot bridge
(`src/client/godot.ts`), the scripts that make and copy the build (`scripts/build-godot.mjs`, `scripts/put-game.mjs`)
and the page's tests.

**This starter ran on our own computer and online in test mode.** "Put it online" below was run as written, on a
`workers.dev` address. "Sell for real" and the admin on a live address are the same code and the same commands as in
the other starters, where we ran them; here they are not run.

## How it fits together

```
the browser
  GET /                 -> the Worker: the build's index.html, with a nonce and the shop's two lines added
  GET /index.js, /index.wasm, /index.pck, /index.png, /index.icon.png, /index.audio.worklet.js, ...
                        -> the Worker: the build's files, each with the type of its name and "ask again" as its cache rule;
                           /index.wasm comes from index.wasm.br, with "Content-Encoding: br"
  GET /shop/*           -> Cloudflare's static files (this folder's build), no Worker
  /api/*                -> the Worker: the kit's shop and player sign-in, on D1
  GET /admin            -> the Worker: the admin's page, a small page of its own with its own policy
  GET /admin/*          -> Cloudflare's static files (the admin's script and stylesheet), no Worker
  /api/admin/*          -> the Worker: the kit's admin, behind the kit's guard
  /api/admin-signin/*   -> the Worker: the kit's admin sign-in (the owner's wallet, passkey or Nanoterra account)
  /nanoterra/*          -> the Worker: the kit's Sign in from Nanoterra
  GET /nano-game.json   -> the Worker: the listing file that Nanoterra's "Launch my game" reads

the page
  the engine's canvas   (Godot: WebAssembly and WebGL 2)
  the kit's sheets      (the Looks sheet, the pay sheet, the sign-in sheet: over the canvas)
  the bridge            one line each way (the page's half is the kit's, with src/client/godot.ts under it;
                        the game's half is addons/nano_page/nano_page.gd in the Godot project)
```

**Where the Godot project is.** This folder works in two layouts, and it finds the project itself
(`scripts/godot-project.mjs`). In a game of your own, this folder is inside the Godot project, beside
`project.godot`: the project is the folder above (`..`), when that folder holds `project.godot`. In the starter, this
folder is beside the project, which is the folder `godot`: the project is `../godot`. Below, `<project>` is that
folder. The empty file `.gdignore` in this folder keeps the editor from reading this folder as the game's files (it
would import every picture of `node_modules`): keep it.

**Where the build is.** `npm run game` copies the engine's Web export into `public/game`, and this folder's build
copies it to `dist/client/game`. So the game is part of the site's static files: no bucket. One static file of a
Worker may be 25 MiB, and the engine (`index.wasm`) is 32.0 MB. So `npm run game` packs it with Brotli:
`index.wasm.br`, 7.7 MB. The starter's whole copy is 8.0 MB in 9 files. `npm run game` stops at another file that is
too big (a game's pack, `index.pck`, with much in it: the starter's is 22 KB).

**Why the Worker serves it all the same.** Cloudflare could answer those files by itself. Three things need the
Worker, so it runs first for `/game/*` (`wrangler.jsonc`, `run_worker_first`), answers "not found" there, and gives
the files at `/`, `/index.js`, `/index.wasm` and `/index.pck` itself (`src/worker/game.ts`):

- The page gets the shop and a nonce as it goes out (the next paragraph).
- The engine is packed. A browser can use it only when the answer says `Content-Encoding: br` and carries the type
  `application/wasm`. The Worker answers `/index.wasm` from `index.wasm.br` that way, with `no-transform`, so that
  nothing packs it a second time. `/index.wasm.br` itself is no address of the game.
- Every file gets its type from the Worker's own list, and `Cache-Control: no-cache`. The build's file names have no
  hash in them, so a new build must reach a player at once. The browser asks each time, and the file's `ETag` makes
  that a short answer.

A game file's address is the page, a file whose name starts with `index.` (the export's own files), or a second pack
of the game's own with a plain name (`level-2.pck`). We did not run a game with a second pack.

**Why the page is not in this folder's build.** The game's page is the engine's own `index.html`, a file of the Godot
export. The Worker changes two things as it goes out (`HTMLRewriter`): it adds the shop's stylesheet and the shop's
script, and it writes a nonce on each inline block of the page (the script that starts the engine, and the page's
styles). So a new shop needs no new game build, and a new game build needs no change here.

**The headers.** The page needs no cross-origin isolation: the export has no threads (`variant/thread_support=false`
in `<project>/export_presets.cfg`). The security policy (`src/shared/security.ts`) has no `'unsafe-inline'` and no
`'unsafe-eval'`. The engine ran under it with no error, and so did the game's half of the bridge, which never calls
`JavaScriptBridge.eval` (that call needs `'unsafe-eval'`). The policy has `'wasm-unsafe-eval'` for scripts, because
the engine is WebAssembly.

**The page's side of the bridge, `src/client/godot.ts`.** The kit looks for `window.nanoPage`. A Godot game cannot
put that object on the page by itself: a function that GDScript gives to the page cannot answer a value, and two of
the kit's calls want an answer. So the game puts its functions on `window.nanoGodot` and sends `nano-godot`, and this
file makes `window.nanoPage` from them and sends the kit's `nano-page`. Either side may come first. `main.ts` imports
it first; nothing else names it.

## Run it on this computer

```sh
npm install
npm run godot       # the check of the game's scripts, then the Godot export into <project>/build: 5 to 6 seconds on our Mac
npm run game        # copies <project>/build into public/game, and packs the engine: a few seconds
npm run up          # starts the game's server and keeps it running: it prints the address (http://localhost:8787 on our Mac)
npm run down        # stops it
npm run check       # the type checks, the tests and the build: run it before a push or a deploy (under a minute on our Mac)
```

`npm install` can print two notes. Neither needs an action: go on to the next command.

- A count of vulnerabilities, with `npm audit fix --force`. Do not run the audit fix: it changes the packages.
- A warning about install scripts. npm 11.19 (ours) prints it on a Mac as:

  ```
  npm warn install-scripts 3 packages have install scripts not yet covered by allowScripts:
  npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
  npm warn install-scripts   fsevents@2.3.3 (install: (install scripts present))
  npm warn install-scripts   workerd@1.20261217.1 (postinstall: node install.js)
  npm warn install-scripts
  npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
  ```

  esbuild and workerd are the tools of the local server; fsevents (a Mac's only) has its line in another form. The
  first line means that this folder's `package.json` has no `allowScripts` list, npm's new list of the packages whose
  scripts may run. Each other line names a package and the script that it has (`postinstall` runs after the package
  is in place). With npm 11.19 the scripts still ran: esbuild and workerd put their programs in place. Do not run
  `npm install-scripts approve` or `deny`: each writes an `allowScripts` list into `package.json`. npm 11.9 prints no
  such warning.

`npm run godot` needs Godot 4.8 (the standard build) with its Web export templates. It finds the editor's program
by `--godot <program>` (a `Godot.app` is fine), the `GODOT` environment variable, the usual place of the macOS app, or `godot` in the PATH.
It is done when its last line starts with `WEBBUILD result=Succeeded`; `npm run godot -- --check` checks the scripts
only (the top `AGENTS.md`, "How to work").

We ran these commands on a Mac only. On Windows (seen with the other starters, whose `scripts/dev-server.mjs` is the
same file; not run here) the server listens on `127.0.0.1` only (IPv4), so a program that forwards a port to it must
name `127.0.0.1`, not `localhost`.

`npm run up` runs `npm run dev` (the build of the shop and the admin, the local database's tables, the Worker) as a
process of its own: it still runs after the command window, or the AI helper, that started it ends. It stops this game's
older server first, so there is one server and it has the newest build. Its output is in `.wrangler/dev-server.log`.
`npm run down -- --port 8787` stops the server on that port, also one that another window started. Use it only when that
server is this game's. `npm run dev` alone still works: it runs in the window, and it ends with it.

**After `npm run game`, `npm run build` or `npm run check`, start the server again (`npm run up`).** The server gives
the files of `dist/client`, which only a build writes. A second server of one game gets the next port (8788) and
shares the local database with the first: keep one.

`npm run game` takes the folder that the Godot build makes (`npm run godot`): `../build` in a game of your own (this
folder inside the Godot project), and `../godot/build` in the starter. It prints the folder that it took, after the
number of files and their size: `9 files, 8.0 MB, from ../godot/build in public/game` for the starter. Its MB is
1,000,000 bytes. The size depends on the game: the engine is the same, the pack and the pictures are the game's (a lab
game with a pack of 40 KB: `9 files, 8.1 MB, from ../build in public/game`).
`npm run game -- --from <folder>` takes a build from another folder, for example one copied from another computer.
The folder must have `index.html` at its top, with `index.js`, `index.wasm` and `index.pck` beside it: so the export's
path must end in `index.html`. The build is not in git: it is a build result, and it holds Godot's engine.
`npm run build` is two builds: the shop's (`vite.config.ts`), then the admin's (`vite.admin.config.ts`) into the same
folder. Neither one is the engine's build.

The tests need no engine build, no network and no wallet. They do read the game's scripts: every `.gd` file of `<project>`.

### Try a look on this computer

Signing in needs a wallet app on a phone, and a phone cannot reach `localhost`. So on this computer nobody can sign
in, and a look with a price has no Wear key. Two ways to see a look on the character all the same:

**A test player.** (We ran it: a test player of `--all` wore "Sea King", and the game showed the crown and the
purple shirt.) It is a signed-in player in the local database, with the looks that you name.

```sh
npm run player -- --all        # or: npm run player -- <look id> <look id>
npm run player -- --remove     # takes the test players out again
```

It prints one line to paste into the browser's console on the game's page. Then open the shop: each look that the
test player owns has a Wear key. A test player of `--all` has no Buy key. To see the pay screen, make a test player
with no look (`npm run player`) and press Buy two times: the order is a test order, and the local server reads the
XNO price from the internet for it (the tests never do). `--remove` takes the test players' orders out too. The
script writes only to the database on this computer (`.wrangler`). It cannot write to the database on Cloudflare,
where only a paid order gives a look.

The line that it prints holds the test player's session value, two times (in the line to paste, and alone in the last
line). That value is no secret of the owner: it opens a test player in the database on this computer only, for one
day. It still stays in a helper's log, so take the test players out when the work is done (`--remove`). The script
takes a word that starts with `--` and is not `--all` or `--remove` for nothing, and says so: a mistyped `--all`
gives a player with no look.

**Where the worn look is kept.** The server keeps what a player owns, in its database. Which look the player wears is
kept by the page, in the browser's storage for the game's address (`localStorage`, the key `worn.v1`: the look's id;
`src/client/main.ts`): the server and the kit's shop keep nothing of it. So after a reload in the same browser the
test player wears the same look. In a fresh browser (another browser, or a private window) the same test player wears
the free look, and each look that it owns has its Wear key again. A look that the player does not own any more gives
way to the free look (`wornLook` in `main.ts`). We ran it with a test player of `--all`: Wear on "Sea King", then a
reload: the game's first `worn` line was Sea King's, 0.8 seconds after the page load. Then a new browser with the same
test player: the free look, "Deckhand", and a Wear key on Sea King.

**One line in the console.** The page tells the game the look as one line, and anyone can type that line:

```js
window.nanoPage.set("body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0")
```

The game reads it at once: it builds the hat, and it paints the game's own body. This tests the game's script
alone, not the shop. It is also why a look may never change a rule: every player can type it. The shirt of the
Nanoterra character is not in this line: the page gives that body to the game by another path (`src/client/body.ts`).

### For a browser that a program drives

- `<html data-game-there>`: the game's half of the bridge is on the page (`window.nanoPage`, which
  `src/client/godot.ts` makes when the game's autoload `NanoPage` starts); the page's keys show from then on. It does
  not say that the game is on the screen.
- `<html data-game-worn>`: the newest `worn` line that the game told the page, as JSON. It proves what the character
  shows. It is there when the game's reader ran, so it is the mark to wait for before a picture. On our Mac it came
  0.9 to 2.3 seconds after the page load.
- `<html data-game-body>`: the newest `body` line, as JSON (`{"ok":1,"toon":10596,"ink":0,"bones":28}`). `ok` is 1
  when the game took the page's body (the Nanoterra character). It is the same for every body, and it does not
  prove that the body is on the screen: a picture tells which one shows. With `character: "own"` it is not there.
- `<html data-bar="1">`: a controller's Start opened the page's keys, and the game waits. `<html data-n133-input="pad">`:
  the controller was the last input (the kit sets it). A program has no controller: put one mapped pad in place of
  `navigator.getGamepads` before the page loads, then dispatch `gamepadconnected`.
- The page's own keys are in `#shop-ui`, with the class `shop-key`: three of them, so the class alone does not pick
  one. The Shop key is the one with the text "Shop". The Sign in key has the text "Sign in" for a visitor and the
  player's name or short address for a signed-in player; it is the only one with `aria-haspopup`
  (`#shop-ui .shop-key[aria-haspopup]`). The third, "Sign out" (`.shop-key-wide`), is in the menu that the Sign in key
  opens for a signed-in player. A selector by place is a trap: `.shop-key:nth-of-type(2)` is the Sign in key.
- The kit's sheets have the kit's own classes (`n133s-...`): read them from the page, they are not this folder's. In
  the kit's 0.41: a look's key (Wear or Buy) is `.n133s-look:nth-child(n) .n133s-btn`, the offer's second Buy is
  `.n133s-offer-key`, and a sheet's close key is `.n133s-close`. The page has one close key for each sheet: take the
  one that shows. The shop's sheet is a `<dialog>`, open while it shows (`dialog.n133s-sheet[open] .n133s-close`);
  the sign-in sheet is hidden while it is closed (`.n133-signin:not([hidden]) .n133s-close`).
- Wait for `data-game-there` before a click on "Shop". A click before it finds no key.
- To tap a point of the game, send `mousedown` and then `mouseup` to the canvas at that point.
- `/admin` is a page of its own, with no game and no `data-game-*` mark: wait for its text "Sign in" (the kit's
  sign-in screen), not for a mark.
- A key of the keyboard reaches the game only while the engine's canvas (`#canvas`) has the focus. Godot's page gives
  it the focus at the start, and the starter's game takes it again after a sheet closes; a game that does not needs a
  click on the canvas after a sheet (the top `AGENTS.md`, "Before you say that it works").
- A headless Chrome draws the game with WebGL 2. We ran it with software WebGL
  (`--use-angle=swiftshader --enable-unsafe-swiftshader`), and with the real GPU of a Mac
  (`--use-angle=metal --enable-gpu`).
- The game's own half is on `window.nanoGodot`. Its `motion` array is the body's motion: `window.nanoGodot.motion[1]`
  is 1 while the starter's character is in the air. A play script can wait for it after a tap or the space bar.
- In test mode, `#record=<number>,<number>` in the address shows the Nanoterra character of that packed record
  (`recordFromAddress` in `src/client/main.ts`). It can name a body and nothing else. We ran it in a
  lab game made from this starter: `#record=2359296,1642` showed a character in a blue shirt. `data-game-body` was the
  same as for the kit's first body (`toon` 10596), so only a picture tells the two apart.
- `npm run pixel -- <picture.png> <x> <y> [size]` reads the colour of a picture: the median of each channel in a box
  whose top left corner is at x, y (the picture's pixels), 10 × 10 when no size is given. It prints one line,
  `PIXEL x=1000 y=500 size=10 median=539d53`, or `PIXEL refused: ` and why, with exit code 1. It reads the PNG
  pictures that a browser takes (8 bits a channel, RGB or RGBA, not interlaced) with Node alone: the computer needs no
  image tool (`scripts/pixel.mjs`). The light of a game is measured with it (the top `AGENTS.md`, "The light in a game
  of your own"). On the three boxes of two lab pictures it gave the same colours as another reader (`aaffa4`,
  `aaffa3`, `abffa5` and `539d53`, `539d53`, `549e54`).
- We drove a headless Chrome at four sizes: 390 × 844 and 844 × 390 (a phone, with touch), 1024 × 1366 (a tablet,
  with touch) and 1440 × 900. The console had no error at any of them.

### What a player clicks

The Shop key opens the looks, each with its price. Buy on a look shows that look's offer, with a second Buy key. The
second Buy makes the order and shows the pay screen: in test mode it says "TEST MODE: DO NOT PAY" and has no address
(where the QR code would be, there is a grey blur with the stamp over it).
A player who is not signed in sees the offer after the first Buy, and the sign-in choices after the second. The
stamp's words are on two lines in the page's text ("TEST MODE:", then "DO NOT PAY"). The key at the top right shows
the signed-in player's own address: the pay screen itself has none. The local server reads the XNO price from the
internet (CoinGecko) for a test order: it sends nothing else out of this computer.

### Keep the server running

`npm run up`, above. `npm run down` stops the server with every process that it started. On Windows (the same script
as in the other starters; not run here) it starts the server through Windows' own process service, because a child
process ends with the session or the job of the program that started it.

## Put it online

Before the first time: run the check (`npm run check`), and save the game in a git history. If the game's server runs
on this computer, start it again after the check (`npm run up`): the check writes `dist/client` again, and a server
that ran through that can answer 404 for the admin's files. The game's `.gitignore` keeps the build folders and the
secret files out of the history: use it as it is. Three things look like a secret and are not: the public test numbers
in `src/worker/warm.ts`; the two values named `seed` in `test/scheme.test.ts` (the two fixed vectors of the passkey
scheme: each comes from the public number `prf` beside it and the texts of `src/shared/scheme.ts`, the file is the
same in the public starter, and they are nobody's wallet); and the keys and tokens that the tests make new at each
run. `npm install` can print a count
of vulnerabilities (with `npm audit fix --force`) and a warning about install scripts ("not yet covered by
allowScripts"; "Run it on this computer" says what it means): do not run the audit fix, which changes the packages,
and do not approve the scripts. Go on to the check.

Once:

```sh
npx wrangler whoami                     # is this computer connected to a Cloudflare account already?
npx wrangler login                      # only if it is not: it opens Cloudflare's page in a browser
npx wrangler d1 create <your-game>
```

`whoami` prints the account's email address and its id: keep both out of a file and out of a chat. It also prints the
path of the file that holds the sign-in: do not open that file. Other commands print the id too (a failed deploy has
it in an address and in a link), so mask an email address and a 32-digit id before a command's output goes into a
file. When nobody is signed in, `whoami` still ends with exit code 0: read its words ("You are not authenticated").
Wrangler then offers `wrangler deploy --temporary`, which puts a Worker in a temporary account that is not yours.
**Never use `--temporary`:** the game belongs in your own account. `wrangler login` needs one click in a browser on
this computer, and it waits 2 minutes for that click: if it ends with "Timed out waiting for authorization code", run
it one more time. With nobody there to click, stop: nothing is online, and the check and the history are done. After
each `create`, wrangler asks "Would you like Wrangler to add it on your behalf?". Say no: `wrangler.jsonc` has the
database already, and a yes adds a second, wrong one. Copy only the database's id into the file. In a shell with no
keyboard (an AI helper's), wrangler answers its questions itself, and says so ("Using fallback value in
non-interactive context"): no for the `create`, and yes for the tables question of the first deploy. Read each answer
in the output, and check after the `create` that `wrangler.jsonc` has no new lines.

Then put your own names in two places: `name` and the database's name and id in `wrangler.jsonc`; the game's words
in `src/shared/game.ts` (its name, one line, the creator's name). The game's own domain goes in the three texts of
`src/shared/scheme.ts`, once, before your first passkey (then `npm test` prints the two vectors for
`test/scheme.test.ts`). The two pictures of the listing
(`public/art/wide.jpg` and `tall.jpg`) are the starter's own game: make your game's own before you send the game to
Nanoterra. The rule, which `test/listing.test.ts` checks: a JPEG under 1 MB each, the wide one 960 x 540 or more, the
tall one 540 x 720 or more. 1600 x 900 and 900 x 1600 are good sizes. To take them from the game: a browser window of
the picture's size, the page's own keys hidden (`#shop-ui`), saved as JPEG. The names can be set before the game goes
online. The database's id cannot: `wrangler d1 create` prints it, so leave the zeros until then (zeros there mean:
this game is not online yet). The `name` in `package.json` shows in npm's own output, and it counts once: when an AI
helper deploys to an account that has no workers.dev name yet, wrangler (4.149) takes it as the account's workers.dev
name with no question (read in wrangler's code; an account that has a name keeps it). Set it to the name you want there
before that first deploy.

For each new Godot build:

```sh
npm run godot                           # the Godot build
npm run game                            # the Godot build into public/game, with the engine packed
npm run deploy                          # the web side's build (with the game in it), new database tables, the Worker
```

The first `npm run deploy` asks if it may apply the database's tables ("About to apply 4 migration(s)"): yes. The
deploy uploads the game's files with the rest of the site (8.0 MB for the starter). After `wrangler.jsonc`
changed (the database's id), run the check one more time before a push.

A change to the web side alone needs only `npm run deploy`: no Godot build.

The game works on the free `workers.dev` address. The Workers Free plan gives an account 5 timed jobs (cron
triggers), so the starter asks for none: `"crons": []` in `wrangler.jsonc`. A payment is found while the pay screen
is open, when anyone opens the game, and by "Check payments" in the admin's Sales tab: each only until 75 minutes after
the order's start. With a free cron trigger in your account, write `["*/10 * * * *"]` there: the Worker then looks for
payments every 10 minutes too. A deploy that asks for a timed job
in an account with none left ends with a red `ERROR` (code 10072) and exit code 1, after it deployed the Worker.

To check the live game: `/api/config` must say `"testMode": true` and the page must show the red "Test mode" mark
until the creator turns test mode off. The pay screen opens only for a signed-in player, and `npm run player` makes a
player on this computer only: on the live address a person signs in with a wallet. There the session cookie's name is
`__Host-session`, not `session`. On the pay screen the words "TEST MODE:" and "DO NOT PAY" are on two lines.
The engine goes out packed with Brotli as it is in the site's files: `/index.wasm` answers with
`Content-Encoding: br` and 7.7 MB. We ran this part once: the live game showed its first screen with the character
0.7 to 1.8 seconds after the page opened, at four screen sizes in headless Chrome, with no console error.

To take a game offline, delete two things: the Worker (`npx wrangler delete`) and the database
(`npx wrangler d1 delete <name>`). Cloudflare's page deletes the Worker alone: the database stays until it is deleted
too.

## Sell for real

1. Put your own Nano address in `RECEIVE_ADDRESS` (`wrangler.jsonc`). It is public. Never put a seed, secret words or
   a private key in any file or any chat: the game needs none.
2. Play it in test mode on the live address.
3. Set `TEST_MODE` to `"off"` and deploy.

We did not take a real payment with this starter. The money path is the kit's, and the tests run the kit's own money
rules on this game's tables (`test/kit.test.ts`).

## The looks

`looks.json` holds them: an `id`, a `name`, a price in US dollars (`priceUsd`) and a `change` (a `body` colour, an
optional `hat` and `hatColor`). One look must be free. The page sends the worn look to the game as one line
(`stateLine` in `src/shared/looks.ts`: the kit's words), and the game paints the body and builds the hat (in the
starter: `godot/starter_game.gd`, `_read` and `_build_hat`).

A hat is one of the kit's four words: `cap`, `beanie`, `crown`, `tophat`. The list is the kit's
(`@nano133/nanoterra/looks`), and a game cannot add a word to it. The game's script decides what shape each word
builds, so the shape is the game's own; a new shape needs a new Godot build. A new colour or price needs only
`npm run deploy`.

**Which body shows.** `GAME.character` in `src/shared/game.ts` is `"nanoterra"`: the body is the kit's character,
the one that a player has on Nanoterra, or the kit's first body for everyone else. The page builds it
(`src/client/body.ts`: three.js and the kit's character load after the game is on the page, not with the first
screen) and the game draws it (`addons/nano_page/nano_body.gd` in the project). A look paints its shirt and gives it a hat.
One case keeps the shirt: under the free look, a player's own Nanoterra character (a player who came from Nanoterra,
or `#record=` in test mode) keeps the shirt that the player made, and each other look paints over it (`showBody` in
`src/client/main.ts`). In a lab game the `#record=` character showed its blue shirt under an orange free look.
With `"own"` the page gives no body: the game shows its own, and a look gives it a colour and a hat.

A look changes how the character looks, and nothing else.

## The admin (`/admin`)

A private page for the owner: the money, the looks, the sales, the players and the settings. It is the
kit's admin, used as it is. The wallet of `RECEIVE_ADDRESS` opens it (Berry Wallet or Nautilus), for one day. It
works on the live address only: a wallet app on a phone cannot reach `localhost`. We did not sign in to the admin of
this starter with a real wallet, a passkey or a Nanoterra account: its code is the kit's, and `test/admin.test.ts`
runs the kit's rules on this Worker.

- **Two more ways in, after the wallet.** A passkey: the owner signs in with the wallet once, then Settings,
  "Passkeys", "Add a passkey" (set the game's own domain in `src/shared/scheme.ts` first: "Put it online"). It
  belongs to one address for good, so the owner adds a new one when the game moves to its own domain. "Continue with
  Nanoterra": the person who is signed in at nanoterra.party with a passkey as this game's creator, when
  `RECEIVE_ADDRESS` is that account's address or a wallet linked to it. It shows when the game has
  `NANOTERRA_CLIENT_ID` and `NANOTERRA_SECRET`, and it trusts Nanoterra with `/admin`, never with the money. An owner
  who does not want it takes the `nanoterra` line out of `adminSigninOf` (`src/worker/admin.ts`).
- The Worker answers `/admin` itself, with a policy that allows this site's own files, the kit's person check
  (Cloudflare Turnstile, named in the policy when it is off too) and nothing that the engine's page needs. The engine's
  page and its policy are not changed by it.
- The Looks tab shows the kit's flat picture of each look. The engine draws the game's character, so this page cannot.
- The Looks tab never changes the game. "Copy for my AI" in its Draft bar gives a text for an AI helper, which changes
  `looks.json`.
- Game switches (Settings, "Set once") has five switches: the character (`nanoterra` or `own`), Sign in from
  Nanoterra (`exchange`, `ticket` or `none`), the friends list (`nanoterra`, `own` or `off`), the Nanoterra emotes and
  free play (`on` or `off`). The kit's `dist/admin/switches.d.ts` has the words. Four of them start from
  `gameDefaults` in `src/worker/admin.ts` (the character's word is `GAME.character`), and free play starts as `on`.
  The starter's words are right for a game that copied this folder. A test reads `gameDefaults` itself, so a game
  with another word changes that one line and no test.
- **A press in Game switches is saved, and it changes nothing.** No route of this starter reads the switches. Their
  own words say that two of them are part of the listing file; in this starter the listing file's words are fixed in
  `src/worker/index.ts` (`listing`), and the body that shows is `GAME.character`. Tell the owner so.

The five tabs, for a helper who cannot sign in on this computer:

| Tab | What it holds |
|---|---|
| Home | The setup steps (each "Done" or with "How to fix") until the game can sell; then the money, one To do, the latest sales and the best sellers |
| Looks | Each look as a tile with its name, its price and its colour, a sheet to change it, and the Draft bar. No Rounds: this game sells no rounds |
| Sales | "Send back" (each with "I sent it"), each sale, the key "Check payments", and "Payment with no sale" with its key "Check the address" |
| Players | The looks that each player owns, with a search, filters and Copy |
| Settings | "Sometimes": the admin's sign-ins and Theme. "Set once": Game switches and Game details (the address, the nodes, the price) |

While `RECEIVE_ADDRESS` is the example address, the page says "No owner address yet" and `/api/admin/summary` answers
403: nobody holds that address, so nobody can sign in.

Good to know on this computer:

- Only the sign-in screen shows. A wallet app on a phone cannot reach `localhost`, and the starter has no test login
  for the admin, on purpose (`npm run player` makes a player, never an admin). With no Nanoterra client id
  (`NANOTERRA_CLIENT_ID` is `"none"`, as the starter has it) the screen has "Sign in", "Use my passkey", "Berry
  Wallet" and "Nautilus", and no "Continue with Nanoterra": that is right.
- A clean load of `/admin` prints an error in the browser's console: 401 for `/api/admin/summary` (the guard at
  work) and a 404 for `/favicon.ico`. Neither is a fault. A lab run opened `/admin` of a game made from this starter
  in headless Chrome on 2026-12-19, at 1280 × 720 and 390 × 844: the screen above, and those two lines only.
- A timed job (`crons`, when you set one) does not run under `npm run dev`. It runs online.
- The owner's passkeys use the scheme of `src/shared/scheme.ts`, which is frozen after its first use (put your own
  domain in it first). The players have no passkey yet.
- Both builds print an `[EVAL]` warning for `nanocurrency-web`. It is that package's own, and it did no harm.
- If the game's page answers 404, `public/game` is empty or the server ran through a build: `npm run game`, then
  `npm run up`.

## The tests

| File | What it holds |
|---|---|
| `test/kit.test.ts` | The kit's own money rules and the store rules of the player's sign-in and of the admin's, run on this game's D1 tables. |
| `test/api.test.ts` | The API: a visitor, another site, a signed-in player; test mode has no address; a paid order gives the look once. |
| `test/purchases.test.ts` | A payment is found after the buyer closed the page, and a new migration keeps every purchase. |
| `test/page.test.ts` | The security policy, a game file's address, a game file's answer (its type and its cache rule), the lines of the bridge, and the admin's page. |
| `test/admin.test.ts` | The kit's admin rules on this Worker: its conformance suite, its sign-in chain contract and its store contract. |
| `test/nanoterra.test.ts` | The kit's rules of Sign in from Nanoterra on this Worker, and that `/api/me` gives the player's character. |
| `test/listing.test.ts` | The listing file (`/nano-game.json`) by Nanoterra's rules, its two pictures, and that a real address keeps test mode. |
| `test/scheme.test.ts` | The passkey scheme is the one of the first day: two fixed vectors. |

`npm test` runs them. Write a new test only when a fault can lose money, lose a player's progress, or open an account:
a look, a layout, words, a sound or a new feature gets none. Never delete or weaken a money, sign-in, wallet-key or
saved-data test to make a change pass. Those are all of `kit`, `api`, `admin`, `purchases`, `nanoterra` and `scheme`, and in `page`
and `listing` the cases on the security policy and headers, `/admin`, the creator's address and test mode. When a
change breaks any other test, delete it: do not repair it.

**The tests name no game.** They take the game's name from `src/shared/game.ts`, the looks from `looks.json`, and the
game's scripts from every `.gd` file of `<project>` (a folder with a `.gdignore` file is left out). A game that copied this folder changes no test. What
`test/page.test.ts` asks of those scripts: the four words of the page's line and the four hat words, each between
quotation marks (`"body"`, `"cap"`); the pieces of the line `worn body=… hat=… hatcolor=… sheet=…` that the game says
back, as texts joined with `+` or as one format string; and the names of the bridge (`nanoGodot`, `"nano-game"`,
`"nano-godot"`, and the six hooks). The top `AGENTS.md`, "In a game of your own", has the exact pieces.

## Sign in from Nanoterra

The kit's part is `src/worker/nanoterra.ts`. A player who is signed in at nanoterra.party presses Play there and arrives
here signed in. The game needs a client id and a secret for that. Until it has them `/nanoterra/start` answers 503 "not
set up", and that is right. The listing file says `signin: "exchange"` before the two exist.

**Connect my game** (kit 0.41.0). After the game is online and sent, press **Connect my game** on
[nanoterra.party/launch](https://nanoterra.party/launch). The game makes its own secret, keeps it in its database (D1)
and sends Nanoterra only a hash of it. You copy nothing. Press it again to make a new secret. `/admin` then offers
"Continue with Nanoterra" too: your game trusts Nanoterra with its admin page, never with your money. (If you do not want
that, take the `nanoterra` line out of `adminSigninOf` in `src/worker/admin.ts`.)

**By hand**, if you want to: get the client id and the secret on the same page, put the id in `NANOTERRA_CLIENT_ID`
(`wrangler.jsonc`) and add the secret with `npx wrangler secret put NANOTERRA_SECRET` (never in a file). A secret that you
set by hand wins over Connect my game.

This part cannot be tried on this computer: Nanoterra calls your live game. This starter is not listed on Nanoterra, and we did not sign in to it from there: the tests run
the kit's rules for it (`test/nanoterra.test.ts`).

## Not here

The Nanoterra friends window and emotes, passkeys for the players, plays that cost money, and the try-on stage of the
kit's shop.
