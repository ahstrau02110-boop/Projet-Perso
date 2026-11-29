class_name UnitRig
extends Node2D
## Squelette 2D (Skeleton2D + Bone2D) construit depuis un gabarit de data/rigs et
## les pièces découpées d'un asset (ID *-PARTS). Animations procédurales :
## idle (respiration, balancement, clignement, lévitation) et actions pilotées par la vue.

const FLASH_SHADER := preload("res://assets/vfx/shaders/unit_flash.gdshader")

var rig: Dictionary
var skeleton: Skeleton2D
var bones: Dictionary = {}     # nom -> Bone2D
var sprites: Dictionary = {}   # pièce -> Sprite2D
var material_shared: ShaderMaterial
var hover := 0.0

var _t := 0.0
var _blink_in := 2.0
var _blink_t := 0.0
var _rest: Dictionary = {}     # nom d'os -> {pos, rot}
var _seed := 0.0
var _busy_until := 0.0          # pas de balancement d'idle pendant une action


func build(rig_def: Dictionary, parts_asset: String, seed_value: int) -> void:
	rig = rig_def
	hover = float(rig.get("hover", 0))
	_seed = float(seed_value % 97) * 0.37
	_blink_in = 1.5 + fmod(_seed, 2.0)
	material_shared = ShaderMaterial.new()
	material_shared.shader = FLASH_SHADER
	skeleton = Skeleton2D.new()
	add_child(skeleton)
	for b in rig["bones"]:
		var bone := Bone2D.new()
		bone.name = b["name"]
		bone.set_autocalculate_length_and_angle(false)
		bone.set_length(8.0)
		bone.position = Vector2(b["pos"][0], b["pos"][1])
		var parent_name: String = b.get("parent", "")
		if parent_name == "":
			skeleton.add_child(bone)
		else:
			(bones[parent_name] as Bone2D).add_child(bone)
		bone.rest = bone.transform
		bones[b["name"]] = bone
		_rest[b["name"]] = {"pos": bone.position, "rot": 0.0}
	set_parts(parts_asset)


## (Re)texture les pièces — utilisé aussi pour la phase enragée du boss.
func set_parts(parts_asset: String) -> void:
	for p in rig["parts"]:
		var spr: Sprite2D = sprites.get(p["name"])
		if spr == null:
			spr = Sprite2D.new()
			spr.centered = false
			spr.offset = -Vector2(p["pivot"][0], p["pivot"][1])
			spr.z_index = int(p["z"])
			spr.material = material_shared
			(bones[p["bone"]] as Bone2D).add_child(spr)
			sprites[p["name"]] = spr
		spr.texture = Assets.texture(parts_asset, p["name"])


func set_flash(v: float, color: Color = Color.WHITE) -> void:
	material_shared.set_shader_parameter("flash", v)
	material_shared.set_shader_parameter("flash_color", color)


func set_tint(c: Color) -> void:
	material_shared.set_shader_parameter("tint", c)


func set_dissolve(v: float) -> void:
	material_shared.set_shader_parameter("dissolve", v)


func bone(name: String) -> Bone2D:
	return bones.get(name)


func busy(seconds: float) -> void:
	_busy_until = _t + seconds


func _process(delta: float) -> void:
	_t += delta
	var t := _t + _seed
	# respiration : le torse s'étire légèrement
	var torso := bone("torso")
	if torso:
		torso.scale = Vector2(1.0 - 0.012 * sin(t * 2.2), 1.0 + 0.022 * sin(t * 2.2))
	var hips := bone("hips")
	if hips and hover > 0.0:
		hips.position.y = _rest["hips"]["pos"].y - hover * 0.5 - sin(t * 1.6) * hover * 0.35
	if _t > _busy_until:
		for n in ["arm_l", "arm_r", "tail"]:
			var b := bone(n)
			if b:
				var sgn := -1.0 if n == "arm_l" else 1.0
				b.rotation = lerp_angle(b.rotation, deg_to_rad(3.0 * sgn * sin(t * 1.7)), clampf(delta * 6.0, 0, 1))
		var head := bone("head")
		if head:
			head.rotation = lerp_angle(head.rotation, deg_to_rad(1.5 * sin(t * 0.9)), clampf(delta * 4.0, 0, 1))
	var cape: Sprite2D = sprites.get("cape")
	if cape:
		cape.skew = deg_to_rad(2.5 * sin(t * 1.3))
	# clignement
	var eyes: Sprite2D = sprites.get("eyes")
	if eyes:
		_blink_in -= delta
		if _blink_in <= 0.0:
			_blink_t = 0.13
			_blink_in = 2.4 + fmod(t * 7.13, 2.2)
		if _blink_t > 0.0:
			_blink_t -= delta
			eyes.scale.y = 0.15
		else:
			eyes.scale.y = 1.0


## Remet les os d'action en place (fin d'animation).
func reset_pose(duration: float = 0.2) -> void:
	var tw := create_tween().set_parallel()
	for n in ["arm_l", "arm_r", "weapon", "head", "torso"]:
		var b := bone(n)
		if b:
			tw.tween_property(b, "rotation", 0.0, duration)
