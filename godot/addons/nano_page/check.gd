extends Node
# The check of the scripts: it loads every .gd file of the project and counts the ones that do not compile.
# `npm run godot` in the web folder runs it before an export (web/scripts/build-godot.mjs), as the scene check.tscn,
# so the project's autoloads are there as in the game. The engine prints each fault itself, with the file and line.


func _ready() -> void:
	var scripts := _files("res://")
	var faults := 0
	for path in scripts:
		var script: Variant = load(path)
		if script == null or not (script is GDScript) or not script.can_instantiate():
			# A @tool script and an abstract class cannot start here, and they are not faults.
			if script is GDScript and (script.is_tool() or script.is_abstract()):
				continue
			faults += 1
	print("NANOCHECK scripts=%d faults=%d" % [scripts.size(), faults])
	get_tree().quit()


func _files(folder: String) -> PackedStringArray:
	var found := PackedStringArray()
	var dir := DirAccess.open(folder)
	if dir == null or dir.file_exists(".gdignore"):
		return found
	for name in dir.get_directories():
		if not name.begins_with("."):
			found.append_array(_files(folder.path_join(name)))
	for name in dir.get_files():
		if name.ends_with(".gd"):
			found.append(folder.path_join(name))
	return found
