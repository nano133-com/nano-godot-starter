class_name NanoBody
extends Node3D
## The player's body from the page: the nano133 kit's character (the one a player has on Nanoterra), built in the
## page with the kit's own code and drawn here. The page gives the shapes once and one matrix a bone each frame
## (the kit's "@nano133/nanoterra/engine/body" says how the bytes are laid out). This script makes a mesh with two
## bones a vertex and a Skeleton3D, so the engine moves the vertices on the graphics card.
##
##   var body := NanoBody.make(parent, 2.17)  # 2.17: the height that the kit's first body must have, in the
##                                            # units of `parent` (before that node's own scale)
##   body.shown_changed.connect(func(shown): ...)  # true: the page's body shows; false: show your own
##   body.moves(speed, in_air, speed_up)      # each frame, in the same units a second
##   body.head, body.hand                     # nodes that move with the head and the right hand
##
## A body is a drawing and nothing more: keep the collider, the speed and every rule the same for every body.
## The page's numbers are in the first engine's space (X forward, Y right, Z up, centimetres); here they become
## Godot's (x to the character's left, y up, z forward, metres). The body faces +z.

## The page's body came on the screen (true), or a later body was refused (false).
signal shown_changed(shown: bool)

const MAGIC := 0x31444252  # 'RBD1'
const MAX_BONES := 96
const MAX_VERTICES := 90000
const FRAMES := 2

## True while the page's body shows.
var shown := false
## The middle of the head, with the head's turn and size (a hat or a band hangs on it).
var head: Node3D
## The right hand's grip: a held thing stands along +y here.
var hand: Node3D

var _height := 1.3
var _seen := 0
var _bones := 0
var _count := 0
var _skeleton: Skeleton3D
var _drawn: MeshInstance3D
var _paint: StandardMaterial3D


## Makes the body under `parent`. `height` is the height that the kit's first body must have, in the units of
## `parent` (before that node's own scale).
static func make(parent: Node3D, height: float) -> NanoBody:
	var body := NanoBody.new()
	body.name = "NanoBody"
	body._height = height
	parent.add_child(body)
	return body


func _init() -> void:
	# The body's colours are on its vertices.
	_paint = StandardMaterial3D.new()
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 0.85
	_paint.metallic = 0.0
	_skeleton = Skeleton3D.new()
	_skeleton.name = "Bones"
	add_child(_skeleton)
	_drawn = MeshInstance3D.new()
	_drawn.name = "Drawn"
	_drawn.material_override = _paint
	_drawn.visible = false
	# The mesh's own node is under the skeleton, and its `skeleton` path says so. Godot 4.8 gives a new MeshInstance3D an
	# empty path: without that line the mesh follows no bone, and the body slides stiff.
	_skeleton.add_child(_drawn)
	_drawn.skeleton = NodePath("..")
	head = Node3D.new()
	head.name = "Head"
	add_child(head)
	hand = Node3D.new()
	hand.name = "Hand"
	add_child(hand)


## The body's motion, for the kit's walk: the speed over the ground and upward, in the units of `make`'s height a second.
func moves(speed: float, in_air: bool, speed_up: float) -> void:
	var size: float = maxf(scale.y, 0.01)
	NanoPage.moves(speed / size, in_air, speed_up / size)


func _process(_delta: float) -> void:
	if NanoPage.body_version != _seen:
		_seen = NanoPage.body_version
		var ok := _load(NanoPage.body_bytes)
		NanoPage.tell("body ok=1 toon=%d ink=0 bones=%d" % [_count, _bones] if ok else "body ok=0 toon=0 ink=0 bones=0")
		_drawn.visible = ok
		if ok != shown:
			shown = ok
			shown_changed.emit(ok)
	if shown:
		_pose()


static func _pad(n: int) -> int:
	return (n + 3) & ~3


func _load(bytes: PackedByteArray) -> bool:
	var size := bytes.size()
	if size < 64:
		return false
	if bytes.decode_u32(0) != MAGIC or bytes.decode_u32(4) != size:
		return false
	var b := bytes.decode_u32(8)
	var n := bytes.decode_u32(12)
	var unit_height := bytes.decode_float(20)
	if b < 1 or b > MAX_BONES or n < 3 or n > MAX_VERTICES or n % 3 != 0 or not unit_height > 1.0:
		return false
	var places := 64
	var normals_at := places + n * 12
	var color_at := normals_at + n * 12
	var bone_at := color_at + _pad(n * 4)
	var weight_at := bone_at + _pad(n * 2)
	if weight_at + _pad(n) > size:
		return false

	var numbers := bytes.slice(places, color_at).to_float32_array()
	var vertices := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var bones := PackedInt32Array()
	var weights := PackedFloat32Array()
	vertices.resize(n)
	normals.resize(n)
	colors.resize(n)
	bones.resize(n * 4)
	weights.resize(n * 4)
	for i in n:
		# Three vertices are one triangle. The page's order is the other way round from Godot's front side, so the
		# second and the third vertex of each triangle change places.
		var corner := i % 3
		var to := i if corner == 0 else (i + 1 if corner == 1 else i - 1)
		var p := i * 3
		var q := n * 3 + p
		# Godot's x, y, z are the page's -Y, Z, X.
		vertices[to] = Vector3(-numbers[p + 1], numbers[p + 2], numbers[p]) * 0.01
		normals[to] = Vector3(-numbers[q + 1], numbers[q + 2], numbers[q])
		var c := color_at + i * 4
		colors[to] = Color8(bytes[c], bytes[c + 1], bytes[c + 2])
		var first := bytes[bone_at + i * 2]
		var second := bytes[bone_at + i * 2 + 1]
		if first >= b or second >= b:
			return false
		var weight := bytes[weight_at + i] / 255.0
		bones[to * 4] = first
		bones[to * 4 + 1] = second
		weights[to * 4] = weight
		weights[to * 4 + 1] = 1.0 - weight

	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_BONES] = bones
	arrays[Mesh.ARRAY_WEIGHTS] = weights
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)

	# One bone of the skeleton for each of the page's. A bone's pose is the whole matrix that the page gives, so
	# the rest and the skin's bind are both "no move".
	_skeleton.clear_bones()
	var skin := Skin.new()
	for i in b:
		_skeleton.add_bone("b%d" % i)
		skin.add_bind(i, Transform3D.IDENTITY)
	_drawn.mesh = mesh
	_drawn.skin = skin
	# A box that holds every pose, so that the camera never drops the body.
	var unit := unit_height * 0.01
	var reach := unit * 1.25
	_drawn.custom_aabb = AABB(Vector3(-reach, unit * 0.5 - reach, -reach), Vector3.ONE * reach * 2.0)
	scale = Vector3.ONE * (_height / unit)
	_bones = b
	_count = n
	return true


## The matrix `m` of the pose in Godot's space. The page gives 12 numbers a matrix: three rows of four.
func _matrix(m: int) -> Transform3D:
	var p := NanoPage.pose
	var f := 1 + m * 12
	return Transform3D(
		Vector3(p[f + 5], -p[f + 9], -p[f + 1]),
		Vector3(-p[f + 6], p[f + 10], p[f + 2]),
		Vector3(-p[f + 4], p[f + 8], p[f]),
		Vector3(-p[f + 7], p[f + 11], p[f + 3]) * 0.01
	)


func _pose() -> void:
	var p := NanoPage.pose
	var got := p.size()
	if got < 1:
		return
	var matrices := int(p[0])
	if matrices < _bones or got < 1 + matrices * 12:
		return  # the pose of another body: the next one fits
	for m in _bones:
		_skeleton.set_bone_pose(m, _matrix(m))
	if matrices > _bones:
		_place(head, _bones)
	if matrices > _bones + 1:
		_place(hand, _bones + 1)


## Puts a frame where its matrix says: the place, the turn, and one size (the length of its up axis).
func _place(frame: Node3D, m: int) -> void:
	var t := _matrix(m)
	var size := t.basis.y.length()
	if size < 0.0001 or t.basis.z.length_squared() < 0.00000001 or t.basis.x.length_squared() < 0.00000001:
		return
	frame.transform = Transform3D(t.basis.orthonormalized() * Basis.from_scale(Vector3.ONE * size), t.origin)
