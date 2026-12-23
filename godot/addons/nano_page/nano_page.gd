extends Node
## The game's half of the bridge between a Godot web game and its page. It is the autoload "NanoPage".
##
## The page's half is the nano133 kit's: "@nano133/nanoterra/engine". One line each way, never a command:
##
##   The page to the game: ONE line of state, "body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0". The newest line wins.
##     A game script hears it at once (the signal `changed`), inside the page's own call.
##   The page may also give a body to draw (the kit's character; nano_body.gd).
##   The game to the page: a line too, a name and then words of key=value, as "worn body=ff8a3d hat=cap sheet=0".
##     Each one arrives in the page as a 'nano-game' window event (`tell`).
##
## GDScript reaches the page through JavaScriptBridge, with no `eval`: the page's security policy refuses text that
## becomes code. A function that GDScript gives to the page cannot answer a value, so this script puts its functions
## on `window.nanoGodot`, and the page's own script (web/src/client/godot.ts) makes the kit's `window.nanoPage` from
## them. The kit still stays out of the game: the page runs the shop, the sign-in and the pay sheet, and the game
## holds no key. A player can type any line into the browser's console, so no word may change a rule, a score or a
## speed, and no line alone may give a sale or a prize.
##
## In the editor, and in a build that is not for the web, there is no page: `line` stays "" and `tell` does nothing.

## The page's line changed. It comes inside the page's own call, not in a frame of the engine.
signal changed(line: String)

## Printable ASCII, 255 characters at most: the kit's limits for a line of state.
const STATE_LIMIT := 255
## The most characters of a line that the game tells the page.
const TOLD_LIMIT := 200
## The most bytes of a body, and the most numbers of a pose: 96 bones and 4 frames, 12 numbers each, after the count.
const BODY_LIMIT := 4 * 1024 * 1024
const POSE_LIMIT := 1 + 100 * 12

## The time after a sheet of the page closes in which a press on a controller is still the page's (`pad_ready`).
const PAD_WAIT_MS := 100

## The newest line of the page ("" before the page said one).
var line := ""

## The body from the page: the kit's character ("@nano133/nanoterra/engine/body" says how). The page gives the
## shapes once (`body_bytes`; none: the game shows its own body again) and the pose each frame. nano_body.gd reads
## them. A body is a drawing and nothing more.
var body_bytes := PackedByteArray()
var body_version := 0
var pose := PackedFloat32Array()

# The time from which a press on a controller is the game's again (`pad_ready`).
var _pad_from := 0
var _window: JavaScriptObject
var _motion: JavaScriptObject
# Godot frees a function for the page that nothing holds: these stay for the game's whole life.
var _calls: Array[JavaScriptObject] = []


func _enter_tree() -> void:
	if not OS.has_feature("web"):
		return
	_window = JavaScriptBridge.get_interface("window")
	var hooks: JavaScriptObject = JavaScriptBridge.create_object("Object")
	hooks.line = _call(_heard)
	hooks.body = _call(_body)
	hooks.pose = _call(_pose)
	# The speed over the ground, in the air (1) or not, the speed upward: the page reads the three numbers.
	_motion = JavaScriptBridge.create_object("Array", 0.0, 0.0, 0.0)
	hooks.motion = _motion
	hooks.bodyLimit = BODY_LIMIT
	hooks.poseLimit = POSE_LIMIT
	_window.nanoGodot = hooks
	_window.dispatchEvent(JavaScriptBridge.create_object("Event", "nano-godot"))


func _call(to: Callable) -> JavaScriptObject:
	var held := JavaScriptBridge.create_callback(to)
	_calls.append(held)
	return held


func _heard(args: Array) -> void:
	var said := str(args[0]).left(STATE_LIMIT)
	var next := ""
	for at in said.length():
		var code := said.unicode_at(at)
		next += said[at] if code >= 0x20 and code <= 0x7e else "?"
	if next == line:
		return
	if flag(line, "sheet") and not flag(next, "sheet"):
		_pad_from = Time.get_ticks_msec() + PAD_WAIT_MS
	line = next
	changed.emit(line)


func _body(args: Array) -> void:
	var bytes := JavaScriptBridge.js_buffer_to_packed_byte_array(args[0])
	if bytes.size() > BODY_LIMIT:
		return
	body_bytes = bytes
	body_version += 1


func _pose(args: Array) -> void:
	var bytes := JavaScriptBridge.js_buffer_to_packed_byte_array(args[0])
	if bytes.size() > POSE_LIMIT * 4:
		return
	pose = bytes.to_float32_array()


## Tells the page one line: a name, then words of key=value.
func tell(told: String) -> void:
	if _window == null:
		return
	var with: JavaScriptObject = JavaScriptBridge.create_object("Object")
	with.detail = told.left(TOLD_LIMIT)
	_window.dispatchEvent(JavaScriptBridge.create_object("CustomEvent", "nano-game", with))


## The body's motion, for the kit's walk (nano_body.gd calls this).
func moves(speed: float, in_air: bool, speed_up: float) -> void:
	if _motion != null:
		_motion.splice(0, 3, speed, 1.0 if in_air else 0.0, speed_up)


## Gives the keyboard to the game's canvas. The engine hears a key only while its canvas has the focus.
func focus_game() -> void:
	if _window == null:
		return
	var canvas: JavaScriptObject = _window.document.querySelector("canvas")
	if canvas != null:
		canvas.focus()


## True when a press on a game controller is the game's: no sheet of the page is open, and none closed just now. Ask it
## beside each button of a controller. The press that closes a sheet reaches the engine too, up to a few frames later. A
## touch, a click and a key need no such question: the page takes the ones that are for a sheet.
func pad_ready() -> bool:
	return not flag(line, "sheet") and Time.get_ticks_msec() >= _pad_from


## Lets go of the keys that the engine holds as pressed. Call it in the reader when "sheet=1" comes: a sheet takes the
## focus from the canvas, so the key-up of a key that is down then never reaches the engine, and a game that asks for
## held keys (Input.is_physical_key_pressed, is_key_pressed, is_action_pressed, get_axis, get_vector) would go on
## walking after the sheet closes. It sends a key-up for each key of the project's actions (the Input Map, the ui_
## ones too) and for each key in `keys`, and lets go of every action. Give it the keys that the game asks for by name:
## the engine's own actions hold some letters (D, with Ctrl) and not others (S). A held touch is the game's own:
## forget it in the reader. The key-ups reach the game's scripts at once, so a script that keeps its own flag for a key
## (from _input) hears them too: call it before the reader pauses the tree (get_tree().paused), because a paused script
## hears no input.
func release_keys(keys: Array = []) -> void:
	var held := {}
	for key in keys:
		held[int(key)] = true
	for action in InputMap.get_actions():
		for event in InputMap.action_get_events(action):
			var key_event := event as InputEventKey
			if key_event != null:
				for key in [key_event.keycode, key_event.physical_keycode, key_event.key_label]:
					if key != KEY_NONE:
						held[int(key)] = true
		Input.action_release(action)
	for key in held:
		var up := InputEventKey.new()
		up.keycode = key
		up.physical_keycode = key
		up.key_label = key
		up.pressed = false
		Input.parse_input_event(up)
	# The engine keeps parsed events until its next frame. By then the reader may have paused the tree, and a paused
	# node gets no _input: send them now.
	Input.flush_buffered_events()


## A point of the page (CSS pixels from the page's top left corner: where the page's keys are) as a point of the
## game's main viewport (where a Control of the scene or of a CanvasLayer goes), at the window's size now. Ask again
## when the size changes (get_viewport().size_changed). It holds the stretch mode: none ("disabled"), and
## "canvas_items" with "expand" or "keep" (a point in a black bar is outside the viewport: below 0 or past its size).
## A size, as a font's: the difference of two points.
func page_to_viewport(page: Vector2) -> Vector2:
	# On the web the window is the canvas in device pixels, the page's size times devicePixelRatio, and the screen's
	# scale is devicePixelRatio. The screen transform takes the viewport to the window: the stretch and the black bars.
	return get_viewport().get_screen_transform().affine_inverse() * (page * DisplayServer.screen_get_scale())


## The word of a key in a line: word("body=ff8a3d hat=cap", "hat") is "cap". None: "".
func word(from: String, key: String) -> String:
	for part in from.split(" "):
		if part.begins_with(key + "="):
			return part.substr(key.length() + 1)
	return ""


## True only for a word that is exactly "1", as "sheet=1".
func flag(from: String, key: String) -> bool:
	return word(from, key) == "1"


## A word that is a colour of six hex digits, as "body=ff8a3d". Anything else: null.
func color(from: String, key: String) -> Variant:
	var hex_word := word(from, key)
	if hex_word.length() != 6 or not hex_word.is_valid_hex_number():
		return null
	return Color.html(hex_word)


## A colour as six hex digits in lower case with no "#".
func hex(c: Color) -> String:
	return c.to_html(false)
