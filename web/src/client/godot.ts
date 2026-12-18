// The page's side of a Godot game: it makes the kit's `window.nanoPage` from what the game gives.
//
// The kit's page half ("@nano133/nanoterra/engine") looks for `window.nanoPage` and waits for the 'nano-page' event.
// A Godot game cannot put that object on the page by itself: a function that GDScript gives to the page cannot answer
// a value, and the kit asks for two answers (`body` and `motion`). So the game's half (addons/nano_page/nano_page.gd)
// puts its functions on `window.nanoGodot` and sends 'nano-godot', and this file wraps them. It holds no rule of the
// game and no state: main.ts imports it first, and nothing else names it.

type GodotHooks = {
  line: (state: string) => void;
  body: (bytes: Uint8Array) => void;
  pose: (numbers: Float32Array) => void;
  motion: number[];
  bodyLimit: number;
  poseLimit: number;
};

type PageHooks = {
  set: (state: unknown) => void;
  bodyLimit: number;
  poseLimit: number;
  body: (bytes: unknown) => boolean;
  pose: (numbers: unknown) => void;
  motion: () => number[];
};

const page = window as unknown as { nanoGodot?: GodotHooks; nanoPage?: PageHooks };

function wrap(): void {
  const game = page.nanoGodot;
  if (!game || page.nanoPage) return;
  page.nanoPage = {
    set: (state) => game.line(String(state)),
    bodyLimit: game.bodyLimit,
    poseLimit: game.poseLimit,
    body(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.length > game.bodyLimit) return false;
      game.body(bytes);
      return true;
    },
    pose(numbers) {
      if (numbers instanceof Float32Array && numbers.length <= game.poseLimit) game.pose(numbers);
    },
    motion: () => game.motion,
  };
  window.dispatchEvent(new Event("nano-page"));
}

// The game may be there before this script runs, or seconds after it: both orders work.
window.addEventListener("nano-godot", wrap);
wrap();
