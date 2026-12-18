// Where the Godot project is, seen from this folder (the commands and the tests run here).
//
//   a game of your own    web is inside the project, beside project.godot   ->  ..
//   the starter           web is beside the project, which is the folder godot ->  ../godot
//
// One rule, for every file of this folder that reads the project: build-godot.mjs, put-game.mjs and test/page.test.ts.

import { existsSync } from "node:fs";

export const godotProject = () => (existsSync("../project.godot") ? ".." : "../godot");
