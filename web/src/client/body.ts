// The player's body: the nano133 kit's character, built in this page and drawn by the game.
//
// The code is the kit's (`startBody` of @nano133/nanoterra/engine/body): it builds the shapes with the kit's own
// three.js code, sends them to the game once and a pose each frame, and the engine only draws them (the game's body script).
// This file holds what is this game's own: where a hat hangs, and that the body has no ink line.
//
// main.ts loads this file after the game is on the page, so three.js (about 100 kB compressed) never slows the first screen.

import { startBody as startKitBody, type Body, type BodyLook } from "@nano133/nanoterra/engine/body";

export type { Body, BodyLook };

/**
 * Starts the body. Null when this game build takes none: the game keeps its own body. `window.nanoPage` must be there
 * (the 'nano-page' event). The head's frame is the middle of the head (the game's hats are made round it), and the
 * game's one material draws no ink line. Add `frames: ["hand"]` for a thing in the hand (`hand` of NanoBody.ts).
 */
export const startBody = (first: BodyLook): Body | null => startKitBody(first, { head: { lift: 0 }, ink: false });
