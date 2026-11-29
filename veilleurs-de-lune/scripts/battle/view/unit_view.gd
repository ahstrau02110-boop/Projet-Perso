class_name UnitView
extends Node2D
## Représentation d'une unité : ombre, squelette, barres, icônes de statut, bulle de bouclier.
## Ne connaît que ce que le BattleLog lui dit (aucune règle de combat ici).

const SHIELD_SHADER := preload("res://assets/vfx/shaders/shield_bubble.gdshader")
const BASE_SCALE := 0.62

var uid: int
var team: int
var def_id: String
var kind: String
var is_boss := false
var max_hp := 1
var hp := 1
var shield := 0
var energy := 0
var alive := true
var rig: UnitRig
var bars: StatBars
var statuses: Dictionary = {}  # status id -> Sprite2D
var home: Vector2
var body_height := 240.0
var _status_row: Node2D
var _bubble: Sprite2D
var _shadow: Node2D
var _enraged_parts := ""


func setup(spawn: Dictionary, data: DataLoader) -> void:
	uid = spawn["dst"]
	var d: Dictionary = spawn["data"]
	team = int(d["team"])
	def_id = d["id"]
	kind = d["kind"]
	is_boss = d.get("is_boss", false)
	max_hp = int(d["max_hp"])
	hp = int(d["hp"])
	var rig_id: String
	var parts: String
	if kind == "hero":
		var h: HeroDef = data.heroes[def_id]
		rig_id = h.assets.get("rig", "humanoid")
		parts = h.assets.get("parts", "")
	else:
		var e: EnemyDef = data.enemies[def_id]
		rig_id = e.rig
		parts = e.parts
		_enraged_parts = e.parts_enraged
	var s := BASE_SCALE * float(d.get("scale", 1.0))
	_shadow = Node2D.new()
	_shadow.set_script(preload("res://scripts/battle/view/unit_shadow.gd"))
	_shadow.scale = Vector2(s, s)
	add_child(_shadow)
	rig = UnitRig.new()
	rig.build(data.rigs[rig_id], parts, uid)
	rig.scale = Vector2(-s if team == 1 else s, s)
	add_child(rig)
	body_height = _rig_height(data.rigs[rig_id]) * s
	_bubble = Sprite2D.new()
	var tex := GradientTexture2D.new()
	tex.width = 256
	tex.height = 256
	_bubble.texture = tex
	var mat := ShaderMaterial.new()
	mat.shader = SHIELD_SHADER
	_bubble.material = mat
	_bubble.scale = Vector2.ONE * (body_height * 1.25 / 256.0)
	_bubble.position = Vector2(0, -body_height * 0.5)
	_bubble.visible = false
	add_child(_bubble)
	bars = StatBars.new()
	bars.team = team
	bars.show_energy = team == 0
	bars.position = Vector2(0, -body_height - 34)
	bars.z_index = 50
	if is_boss:
		bars.scale = Vector2(1.4, 1.4)
	add_child(bars)
	_status_row = Node2D.new()
	_status_row.position = Vector2(-75, -body_height - 74)
	_status_row.z_index = 51
	add_child(_status_row)
	_refresh_bars()


func _rig_height(r: Dictionary) -> float:
	var top := 0.0
	var by_name := {}
	for b in r["bones"]:
		by_name[b["name"]] = b
	for p in r["parts"]:
		var y := 0.0
		var b: Variant = by_name.get(p["bone"])
		while b:
			y += float(b["pos"][1])
			b = by_name.get(b.get("parent", ""))
		top = minf(top, y - float(p["pivot"][1]))
	return -top + float(r.get("hover", 0))


func center() -> Vector2:
	return global_position + Vector2(0, -body_height * 0.5)


func head_pos() -> Vector2:
	return global_position + Vector2(0, -body_height - 10)


# ---------------------------------------------------------------- état

func set_hp(value: int) -> void:
	hp = value
	_refresh_bars()


func set_shield(value: int) -> void:
	shield = value
	_bubble.visible = shield > 0 and alive
	_refresh_bars()


func set_energy(value: int) -> void:
	energy = value
	bars.ult_ready = value >= 100
	_refresh_bars()


func _refresh_bars() -> void:
	bars.hp_ratio = clampf(float(hp) / max_hp, 0, 1)
	bars.shield_ratio = float(shield) / max_hp
	bars.energy_ratio = clampf(energy / 100.0, 0, 1)


func add_status(status_id: String, data: DataLoader) -> void:
	if statuses.has(status_id):
		var s: Sprite2D = statuses[status_id]
		var tw := create_tween()
		tw.tween_property(s, "scale", s.scale * 1.4, 0.08)
		tw.tween_property(s, "scale", s.scale, 0.12)
		return
	var st: StatusDef = data.statuses.get(status_id)
	if st == null:
		return
	var spr := Sprite2D.new()
	spr.texture = Assets.texture(st.icon)
	spr.scale = Vector2.ONE * (34.0 / maxf(1.0, spr.texture.get_width()))
	_status_row.add_child(spr)
	statuses[status_id] = spr
	_layout_statuses()


func remove_status(status_id: String) -> void:
	var s: Sprite2D = statuses.get(status_id)
	if s:
		statuses.erase(status_id)
		s.queue_free()
		_layout_statuses()


func _layout_statuses() -> void:
	var i := 0
	for k in statuses:
		(statuses[k] as Sprite2D).position = Vector2(18 + i * 38, 0)
		i += 1


# ---------------------------------------------------------------- animations

func play_action(kind_name: String, target_pos: Variant, duration: float) -> void:
	if not alive:
		return
	rig.busy(duration)
	var dir := 1.0 if team == 0 else -1.0
	var arm := rig.bone("arm_r")
	var tw := create_tween()
	match kind_name:
		"basic":
			var lunge := Vector2(dir * 46, 0)
			if target_pos is Vector2:
				lunge = ((target_pos as Vector2) - global_position).normalized() * 46
			tw.set_parallel()
			tw.tween_property(rig, "position", lunge, duration * 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
			if arm:
				tw.tween_property(arm, "rotation", deg_to_rad(-110), duration * 0.45)
			tw.chain().tween_property(rig, "position", Vector2.ZERO, duration * 0.55).set_trans(Tween.TRANS_CUBIC)
		"active":
			tw.set_parallel()
			for n in ["arm_l", "arm_r"]:
				var b := rig.bone(n)
				if b:
					tw.tween_property(b, "rotation", deg_to_rad(-150 if n == "arm_r" else 150), duration * 0.4).set_trans(Tween.TRANS_BACK)
			tw.tween_method(func(v: float) -> void: rig.set_flash(v, Palette.CYAN), 0.0, 0.45, duration * 0.4)
			tw.tween_property(rig, "position:y", -18.0, duration * 0.4)
			tw.chain().tween_method(func(v: float) -> void: rig.set_flash(v, Palette.CYAN), 0.45, 0.0, duration * 0.4)
			tw.parallel().tween_property(rig, "position:y", 0.0, duration * 0.4)
		"ultimate":
			tw.set_parallel()
			var s0 := rig.scale
			tw.tween_property(rig, "scale", s0 * 1.18, duration * 0.35).set_trans(Tween.TRANS_BACK)
			tw.tween_property(rig, "position:y", -40.0, duration * 0.35)
			for n in ["arm_l", "arm_r"]:
				var b2 := rig.bone(n)
				if b2:
					tw.tween_property(b2, "rotation", deg_to_rad(-170 if n == "arm_r" else 170), duration * 0.35)
			tw.tween_method(func(v: float) -> void: rig.set_flash(v, Palette.GOLD), 0.0, 0.6, duration * 0.35)
			tw.chain().tween_property(rig, "scale", s0, duration * 0.4)
			tw.parallel().tween_property(rig, "position:y", 0.0, duration * 0.4)
			tw.parallel().tween_method(func(v: float) -> void: rig.set_flash(v, Palette.GOLD), 0.6, 0.0, duration * 0.4)
	tw.chain().tween_callback(rig.reset_pose)


func play_hit(crit: bool) -> void:
	if not alive:
		return
	var dir := -1.0 if team == 0 else 1.0
	var tw := create_tween()
	rig.set_flash(1.0 if crit else 0.75)
	tw.tween_property(rig, "position:x", dir * (24.0 if crit else 12.0), 0.05)
	tw.parallel().tween_property(rig, "rotation", deg_to_rad(dir * 4), 0.05)
	tw.tween_property(rig, "position:x", 0.0, 0.18).set_trans(Tween.TRANS_CUBIC)
	tw.parallel().tween_property(rig, "rotation", 0.0, 0.18)
	tw.parallel().tween_method(rig.set_flash, 0.75, 0.0, 0.16)


func play_heal() -> void:
	var tw := create_tween()
	tw.tween_method(func(v: float) -> void: rig.set_flash(v, Color("#6CFFB0")), 0.5, 0.0, 0.4)


func play_death() -> void:
	alive = false
	_bubble.visible = false
	for k in statuses.keys():
		remove_status(k)
	var dir := -1.0 if team == 0 else 1.0
	var tw := create_tween().set_parallel()
	tw.tween_property(rig, "rotation", deg_to_rad(dir * 70), 0.45).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_property(rig, "position", Vector2(dir * 30, 10), 0.45)
	tw.tween_method(rig.set_dissolve, 0.0, 1.0, 0.9).set_delay(0.25)
	tw.tween_property(bars, "modulate:a", 0.0, 0.3)
	tw.tween_property(_shadow, "modulate:a", 0.0, 0.8)


func enter_phase(asset_state: String) -> void:
	if asset_state == "enraged" and _enraged_parts != "":
		rig.set_parts(_enraged_parts)
	var tw := create_tween()
	tw.tween_method(func(v: float) -> void: rig.set_flash(v, Palette.PINK), 1.0, 0.0, 0.8)
	var s0 := rig.scale
	tw.parallel().tween_property(rig, "scale", s0 * 1.12, 0.25).set_trans(Tween.TRANS_BACK)
	tw.tween_property(rig, "scale", s0, 0.3)
