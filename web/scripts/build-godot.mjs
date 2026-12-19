// Makes the Godot web build from the command line, with one result line.
//
//   npm run godot                          # the check of the scripts, then the web export into <project>/build
//   npm run godot -- --check               # the check of the scripts only (a second or two)
//   npm run godot -- --godot <program>     # where the Godot editor's program is
//
// The program: --godot, else the GODOT environment variable, else "godot" (a program of that name in the PATH), else
// the usual place of the macOS app. It is the editor's program (it also makes exports), 4.8 or newer, with the "Web"
// export templates installed (the editor: Editor, Manage Export Templates).
//
// It is done when the last line starts with "WEBBUILD result=Succeeded" (exit code 0). The engine's own exit code
// says nothing: an export with a script that does not compile ends with 0, and the game then stops in the browser.
// So this script checks the scripts first: the engine loads every .gd file of the project, with the project's
// autoloads there (addons/nano_page/check.gd), and each fault is printed with its file and line.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { godotProject } from "./godot-project.mjs";

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const project = resolve(godotProject());
const began = Date.now();
const seconds = () => Math.round((Date.now() - began) / 1000);
const end = (line, code) => {
  console.log(line);
  process.exit(code);
};

if (!existsSync(`${project}/project.godot`)) end(`WEBBUILD result=Failed reason=no project.godot in ${project}`, 1);

const MAC = "/Applications/Godot.app/Contents/MacOS/Godot";
const given = option("--godot") ?? process.env.GODOT;
// A path to Godot.app on a Mac names the program inside it.
const program = given?.replace(/\/+$/, "").endsWith(".app") ? `${given.replace(/\/+$/, "")}/Contents/MacOS/Godot` : given ?? (process.platform === "darwin" && existsSync(MAC) ? MAC : "godot");
const run = (...more) => spawnSync(program, ["--headless", "--path", project, ...more], { encoding: "utf8", timeout: 600_000 });

const version = spawnSync(program, ["--version"], { encoding: "utf8" });
if (version.error || version.status !== 0) end(`WEBBUILD result=Failed reason=no Godot program at "${program}": give it with --godot <program> or in GODOT`, 1);

// The editor reads the project's files first (new pictures and models, the list of script classes).
const imported = run("--import");
if (imported.error) end(`WEBBUILD result=Failed reason=the import did not run: ${imported.error.message}`, 1);

if (!existsSync(`${project}/addons/nano_page/check.tscn`)) end(`WEBBUILD result=Failed reason=no addons/nano_page/check.tscn in ${project}: copy the whole folder addons/nano_page`, 1);
const checked = run("--quit-after", "600", "res://addons/nano_page/check.tscn");
const said = `${checked.stdout ?? ""}\n${checked.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "");
const lines = said.split(/\r?\n/);
const faults = [];
lines.forEach((line, at) => {
  if (/^\s*SCRIPT ERROR:/.test(line)) faults.push(`${line.trim()} ${(lines[at + 1] ?? "").trim()}`);
});
const result = said.match(/NANOCHECK scripts=(\d+) faults=(\d+)/);
for (const fault of faults) console.log(fault);
if (!result) end(`WEBBUILD check=Failed reason=the check did not finish seconds=${seconds()}\n${lines.slice(-12).join("\n")}`, 1);
const count = Math.max(faults.length, Number(result[2]));
if (count > 0) end(`WEBBUILD check=Failed faults=${count} seconds=${seconds()}`, 1);
if (args.includes("--check")) end(`WEBBUILD check=ok scripts=${result[1]} seconds=${seconds()}`, 0);

// The build's folder is inside the project: .gdignore keeps the editor from reading the build as the game's files.
mkdirSync(`${project}/build`, { recursive: true });
writeFileSync(`${project}/build/.gdignore`, "");
const exported = run("--export-release", option("--preset") ?? "Web", "build/index.html");
const log = `${exported.stdout ?? ""}\n${exported.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "");
writeFileSync(`${project}/build/export.log`, log);
const errors = log.split(/\r?\n/).filter((line) => /^\s*(ERROR|SCRIPT ERROR):/.test(line));
const made = ["index.html", "index.js", "index.wasm", "index.pck"].every((name) => existsSync(`${project}/build/${name}`) && statSync(`${project}/build/${name}`).mtimeMs >= began - 2000);
if (!made || errors.length) {
  for (const line of errors.slice(0, 12)) console.log(line.trim());
  end(`WEBBUILD result=Failed ${made ? `errors=${errors.length}` : "reason=the export wrote no new build"} seconds=${seconds()} log=${project}/build/export.log`, 1);
}
end(`WEBBUILD result=Succeeded scripts=${result[1]} seconds=${seconds()} build=${project}/build`, 0);
