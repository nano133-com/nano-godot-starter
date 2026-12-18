// The game's public words.

export const GAME = {
  name: "Godot Starter",
  line: "Hop on a small island. Wear a new look.",
  // What the listing file (/nano-game.json) says about the game: Nanoterra's "Launch my game" reads it.
  creator: { name: "Your name" },
  // The two pictures of the listing, in public/art (a wide one and a tall one).
  art: { wide: "/art/wide.jpg", tall: "/art/tall.jpg" },
  // Which body a player has in the game. "nanoterra": the nano133 kit's character, the one that a player has on
  // Nanoterra; the page builds it (src/client/body.ts) and the game draws it (nano_body.gd). "own": the game's own
  // character; the page builds no body (main.ts never loads body.ts), and the engine draws what the game's scripts
  // make. With both words a look gives the body a colour and a hat (the line of state, src/shared/looks.ts). The
  // admin's switch "character" starts from this word (gameDefaults in src/worker/admin.ts).
  character: "nanoterra" as "nanoterra" | "own",
  multiplayer: false,
  regions: ["Global"],
  ages: "18+",
} as const;
