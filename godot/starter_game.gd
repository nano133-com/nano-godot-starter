extends Node3D
## The example game: one character on a small island. A tap, a click, the space bar or A on a controller makes it hop,
## and the words at the top right count the hops.
## It is here to show a bought look on a character: the page's line of state gives the body's colour and the hat
## (NanoPage.changed), and the game says back what it shows (the "worn" line). When the page gives a body (the
## nano133 kit's character: the one a player has on Nanoterra), the game draws that in place of its own (NanoBody).
## Change or replace all of it.
##
## The scene file holds one node: this script makes the camera, the light, every shape and the words, so that the whole
## game can be read in one file. A game made in the editor keeps its own scene and takes only `_read` from here.

# The four hat words of the kit's looks ("none" for no hat). The game leaves out a word that it does not know.
const HATS := ["cap", "beanie", "crown", "tophat"]
const WHITE := Color(1, 1, 1)
# The camera's own field of view (Godot's kind: from the top of the screen to the bottom), and the narrowest screen,
# its width over its height, that still shows the island whole across at that view. On a narrower screen the view
# opens wider, to FOV_LIMIT at most (_fit_camera). A game of your own puts its own camera's numbers here.
const CAMERA_FOV := 45.0
const FIT_ASPECT := 1.394
const FOV_LIMIT := 80.0

var _character: Node3D
var _head: Node3D
var _hat_root: Node3D
var _body_paint: StandardMaterial3D
var _own_parts: Array[MeshInstance3D] = []
var _nano_body: NanoBody
var _body := Color.html("4aa8ff")
var _hat_color := WHITE
var _hat := "none"
var _sheet := false
var _hop := 0.0
var _hop_speed := 0.0
var _wants_hop := false
var _clock := 0.0
var _camera: Camera3D
var _aspect := 0.0
var _words: Label
var _hops := 0
# One mesh for each shape, made once. The sizes are plain: a ball and a box 1 wide, a post and a pill 2 tall and 1 wide.
var _meshes := {}


func _ready() -> void:
	var sky := WorldEnvironment.new()
	sky.environment = Environment.new()
	sky.environment.background_mode = Environment.BG_COLOR
	sky.environment.background_color = Color.html("9cd3f5")
	sky.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	sky.environment.ambient_light_color = WHITE
	sky.environment.ambient_light_energy = 0.4
	add_child(sky)

	_camera = Camera3D.new()
	_camera.fov = CAMERA_FOV
	_camera.near = 0.1
	_camera.far = 100.0
	add_child(_camera)
	_camera.position = Vector3(0, 2.0, 6.2)
	_camera.look_at(Vector3(0, 1.25, 0))

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 35, 0)
	# The Compatibility renderer adds a light with shadows to the rest in sRGB space, so a sunlit side comes out too
	# light (LEARNED.md). Measured in a 1440 x 900 picture: at 0.12, with the sky's own light at 0.4, a side that faces
	# the sun has about the paint's own colour (the island 6fbf73 as 6bc070; at 0.25 it was 7ddc82).
	sun.light_energy = 0.12
	sun.shadow_enabled = true
	add_child(sun)

	_part("post", self, Vector3(0, -0.15, 0), Vector3(7, 0.15, 7), Color.html("6fbf73"))

	_character = Node3D.new()
	_character.name = "Character"
	add_child(_character)
	_body_paint = _part("pill", _character, Vector3(0, 0.75, 0), Vector3(0.8, 0.75, 0.8), _body)
	_head = Node3D.new()
	_head.name = "Head"
	_character.add_child(_head)
	_head.position = Vector3(0, 1.75, 0)
	_head.scale = Vector3.ONE * 0.84
	_part("ball", _head, Vector3.ZERO, Vector3.ONE, Color.html("ffd9b3"))
	# The character looks at the camera: its face is on +z.
	for x in [-0.2, 0.2]:
		_part("ball", _head, Vector3(x, 0.08, 0.45), Vector3.ONE * 0.14, Color.html("22242e"))
	for part in _character.find_children("*", "MeshInstance3D", true, false):
		_own_parts.append(part)
	_hat_root = Node3D.new()
	_hat_root.name = "Hat"
	_head.add_child(_hat_root)
	# The page's body, as tall as the game's own. The kit's character faces +z, as this game's does.
	_nano_body = NanoBody.make(_character, 2.17)
	_nano_body.shown_changed.connect(_show_body)

	var hud := CanvasLayer.new()
	hud.name = "HUD"
	add_child(hud)
	_words = Label.new()
	_words.name = "Hops"
	_words.text = "Hops: 0"
	_words.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_words.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_words.add_theme_color_override("font_color", Color.html("12283a"))
	hud.add_child(_words)
	_place_words()
	get_viewport().size_changed.connect(_place_words)

	NanoPage.changed.connect(_read)
	_read(NanoPage.line)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and event.pressed:
		_wants_hop = true
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		_wants_hop = true
	elif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_SPACE:
		_wants_hop = true
	elif event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_A:
		# The lower button (A on an Xbox pad). The page's sheets use it too; while one is open, this game waits.
		_wants_hop = true


## Reads the page's line: the look, and whether a sheet of the page is open.
func _read(line: String) -> void:
	var body: Variant = NanoPage.color(line, "body")
	if body != null:
		_body = body
	var word := NanoPage.word(line, "hat")
	if word == "none" or HATS.has(word):
		_hat = word
	var hat_color: Variant = NanoPage.color(line, "hatcolor")
	_hat_color = hat_color if hat_color != null else WHITE
	var sheet := NanoPage.flag(line, "sheet")
	# A sheet of the page takes the focus from the canvas, so a key that is down now never sends its key-up to the
	# engine. This game asks for no held key, but a game that does (Input.get_axis, Input.is_physical_key_pressed)
	# would walk on by itself after the sheet: so the game lets go of the keys here (with the keys that it asks for by
	# name: NanoPage.release_keys([KEY_W, KEY_A, KEY_S, KEY_D])), and forgets a press or a touch.
	if sheet and not _sheet:
		NanoPage.release_keys()
		_wants_hop = false
		# The page goes on with the motion that it got last, and _process gives none while the sheet is open: so the
		# body is told that the character stands still, else a body that walked would walk on the spot behind the sheet.
		_nano_body.moves(0.0, _hop > 0.0, 0.0)
	# A sheet of the page took the focus. When it closes, the page gives the focus to its own key, after this
	# call: so the canvas takes it a frame later, and the space bar hops again.
	if _sheet and not sheet:
		get_tree().process_frame.connect(NanoPage.focus_game, CONNECT_ONE_SHOT)
	_sheet = sheet

	_body_paint.albedo_color = _body
	_build_hat()
	# What the game shows now, in the words of the page's line. The page and the tests read it.
	NanoPage.tell("worn body=" + NanoPage.hex(_body) + " hat=" + _hat + ("" if _hat == "none" else " hatcolor=" + NanoPage.hex(_hat_color)) + " sheet=" + ("1" if _sheet else "0"))


func _build_hat() -> void:
	for old in _hat_root.get_children():
		_hat_root.remove_child(old)
		old.queue_free()
	var c := _hat_color
	# Places are in the head's own space: the head is a ball of size 1, its top is at y = 0.5.
	match _hat:
		"cap":
			_part("ball", _hat_root, Vector3(0, 0.3, 0), Vector3(1.04, 0.6, 1.04), c)
			_part("post", _hat_root, Vector3(0, 0.32, 0.5), Vector3(0.7, 0.025, 0.6), c)
		"beanie":
			_part("ball", _hat_root, Vector3(0, 0.26, 0), Vector3(1.06, 0.8, 1.06), c)
			_part("ball", _hat_root, Vector3(0, 0.72, 0), Vector3.ONE * 0.22, WHITE)
		"crown":
			_part("post", _hat_root, Vector3(0, 0.5, 0), Vector3(0.8, 0.09, 0.8), c)
			for i in 6:
				var a := i * PI / 3.0
				_part("box", _hat_root, Vector3(sin(a) * 0.36, 0.68, cos(a) * 0.36), Vector3(0.1, 0.2, 0.1), c)
		"tophat":
			_part("post", _hat_root, Vector3(0, 0.44, 0), Vector3(1.2, 0.02, 1.2), c)
			_part("post", _hat_root, Vector3(0, 0.76, 0), Vector3(0.74, 0.32, 0.74), c)


## The page's body shows, or the game's own does. The hat hangs on the head that shows. Only the drawing changes.
func _show_body(shown: bool) -> void:
	for part in _own_parts:
		part.visible = not shown
	# The page gives the middle of the kit's head, which is 0.84 wide: the hats are made for a ball of size 1.
	_hat_root.get_parent().remove_child(_hat_root)
	(_nano_body.head if shown else _head).add_child(_hat_root)
	_hat_root.position = Vector3.ZERO
	_hat_root.scale = Vector3.ONE * (0.84 if shown else 1.0)


func _mesh(shape: String) -> Mesh:
	if not _meshes.has(shape):
		var made: PrimitiveMesh
		match shape:
			"ball":
				made = SphereMesh.new()
				made.radial_segments = 24
				made.rings = 12
			"box":
				made = BoxMesh.new()
			"post":
				made = CylinderMesh.new()
				made.radial_segments = 28
			_:
				made = CapsuleMesh.new()
		_meshes[shape] = made
	return _meshes[shape]


## One shape with its own paint. The answer is the paint, so that its colour can change later.
func _part(shape: String, parent: Node3D, place: Vector3, size: Vector3, color: Color) -> StandardMaterial3D:
	var node := MeshInstance3D.new()
	node.name = shape
	node.mesh = _mesh(shape)
	var paint := StandardMaterial3D.new()
	paint.albedo_color = color
	paint.roughness = 0.85
	node.material_override = paint
	parent.add_child(node)
	node.position = place
	node.scale = size
	return paint


## On an upright phone the view is narrow: the camera opens wider, so that the island still fits across the screen.
func _fit_camera() -> void:
	var size := get_viewport().get_visible_rect().size
	var aspect := size.x / maxf(1.0, size.y)
	if aspect == _aspect:
		return
	_aspect = aspect
	# The view across stays as wide as it is at FIT_ASPECT, and never gets narrower than the camera's own.
	var across := tan(deg_to_rad(CAMERA_FOV / 2.0)) * FIT_ASPECT / aspect
	_camera.fov = clampf(rad_to_deg(2.0 * atan(across)), CAMERA_FOV, FOV_LIMIT)


## The page's keys sit over the game at the top right, 10 page pixels from the edge, and reach 58 page pixels down. The
## words go just under them on every screen: 70 page pixels down, 10 from the right edge, 20 page pixels tall. A
## Control's place is in the viewport's pixels, and NanoPage.page_to_viewport turns the page's pixels into them.
func _place_words() -> void:
	# Only the web build has a page with keys over the game. In the editor the words stay where they are.
	if not OS.has_feature("web"):
		return
	var top := NanoPage.page_to_viewport(Vector2(0, 70))
	# The viewport's pixels for one page pixel, across and down.
	var one := NanoPage.page_to_viewport(Vector2(1, 1)) - NanoPage.page_to_viewport(Vector2.ZERO)
	_words.add_theme_font_size_override("font_size", roundi(20.0 * one.y))
	_words.anchor_left = 1.0
	_words.anchor_right = 1.0
	_words.offset_right = -10.0 * one.x
	_words.offset_left = _words.offset_right
	# In a black bar (stretch "keep" on a phone) the point is above the viewport: the words then start at its top.
	_words.offset_top = maxf(0.0, top.y)


func _process(delta: float) -> void:
	_fit_camera()
	# The game waits while a sheet of the page is open. It still hears the page, so "sheet=0" starts it again.
	if _sheet:
		_wants_hop = false
		return
	_clock += delta
	if _wants_hop and _hop <= 0.0:
		_hop_speed = 5.5
		_hops += 1
		_words.text = "Hops: %d" % _hops
	_wants_hop = false
	_hop_speed -= 16.0 * delta
	_hop = maxf(0.0, _hop + _hop_speed * delta)
	if _hop <= 0.0:
		_hop_speed = 0.0
	_character.position = Vector3(0, _hop, 0)
	_nano_body.moves(0.0, _hop > 0.0, _hop_speed)
	_character.rotation.y = sin(_clock * 0.8) * deg_to_rad(28.0)
