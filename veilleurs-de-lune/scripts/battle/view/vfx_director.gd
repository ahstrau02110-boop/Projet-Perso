class_name VfxDirector
extends Node2D
## Effets visuels (shaders + particules Godot, aucun spritesheet).
## L'ID d'effet vient des données (skill.presentation.vfx) ; la recette est ici.

const RADIAL := preload("res://assets/vfx/shaders/radial_burst.gdshader")

## id -> {kind: projectile|slash|impact|zone|heal, color}
const RECIPES := {
	"orb_cyan": {"kind": "projectile", "color": Color("#2EE6D6")},
	"orb_violet": {"kind": "projectile", "color": Color("#9B5CFF")},
	"ray_gold": {"kind": "projectile", "color": Color("#FFD36B")},
	"slash_green": {"kind": "slash", "color": Color("#7CF29A")},
	"slash_ember": {"kind": "slash", "color": Color("#FF7A3D")},
	"slash_violet": {"kind": "slash", "color": Color("#B08CFF")},
	"claw": {"kind": "slash", "color": Color("#C8D0FF")},
	"impact_stone": {"kind": "impact", "color": Color("#B9B3E8")},
	"dash_ember": {"kind": "slash", "color": Color("#FF6A3D")},
	"wave_silver": {"kind": "zone", "color": Color("#DDE4FF")},
	"mist": {"kind": "zone", "color": Color("#8FA0FF")},
	"curse": {"kind": "impact", "color": Color("#FF6AD5")},
	"runes": {"kind": "heal", "color": Color("#2EE6D6")},
	"roots": {"kind": "heal", "color": Color("#7CF29A")},
	"heal_gold": {"kind": "heal", "color": Color("#FFE08A")},
	"eclipse": {"kind": "ultimate", "color": Color("#7C5CFF"), "eclipse": 1.0},
	"forest": {"kind": "ultimate", "color": Color("#7CF29A")},
	"ember_storm": {"kind": "ultimate", "color": Color("#FF7A3D")},
	"dawn": {"kind": "ultimate", "color": Color("#FFD36B")},
	"quake": {"kind": "ultimate", "color": Color("#FF6AD5")},
}

static var _glow_tex: GradientTexture2D


static func glow_texture() -> GradientTexture2D:
	if _glow_tex == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		g.add_point(0.25, Color(1, 1, 1, 0.8))
		_glow_tex = GradientTexture2D.new()
		_glow_tex.gradient = g
		_glow_tex.fill = GradientTexture2D.FILL_RADIAL
		_glow_tex.fill_from = Vector2(0.5, 0.5)
		_glow_tex.fill_to = Vector2(1, 0.5)
		_glow_tex.width = 64
		_glow_tex.height = 64
	return _glow_tex


## Joue l'effet d'une compétence du lanceur vers ses cibles. Retourne la durée de vol (s).
func play(vfx_id: String, from: Vector2, targets: Array[Vector2], speed: float) -> float:
	var r: Dictionary = RECIPES.get(vfx_id, {"kind": "impact", "color": Palette.ICE})
	var c: Color = r["color"]
	match r["kind"]:
		"projectile":
			var flight := 0.22 / speed
			for t in targets:
				projectile(from, t, c, flight)
			return flight
		"slash":
			for t in targets:
				slash(t, c)
				burst(t, c, 14)
		"impact":
			for t in targets:
				burst(t, c, 22)
				ring(t, c, 140.0, 0.35 / speed, 0.0)
		"zone":
			for t in targets:
				burst(t, c, 16)
			sweep(c, speed)
		"heal":
			for t in targets:
				rising(t, c)
				ring(t, c, 120.0, 0.45 / speed, 0.0)
		"ultimate":
			for t in targets:
				burst(t, c, 26)
			var center := Vector2.ZERO
			for t in targets:
				center += t
			center = center / maxf(1, targets.size()) if not targets.is_empty() else from
			ring(center, c, 900.0, 0.7 / speed, float(r.get("eclipse", 0.0)))
			ring(from, c, 420.0, 0.5 / speed, 0.0)
	return 0.0


func projectile(from: Vector2, to: Vector2, c: Color, dur: float) -> void:
	var p := Node2D.new()
	p.position = from
	add_child(p)
	var core := Sprite2D.new()
	core.texture = glow_texture()
	core.modulate = c.lightened(0.4)
	core.scale = Vector2(0.9, 0.9)
	var add := CanvasItemMaterial.new()
	add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	core.material = add
	p.add_child(core)
	var trail := GPUParticles2D.new()
	trail.amount = 40
	trail.lifetime = 0.35
	trail.local_coords = false
	trail.texture = glow_texture()
	trail.material = add
	var pm := ParticleProcessMaterial.new()
	pm.gravity = Vector3.ZERO
	pm.initial_velocity_min = 10
	pm.initial_velocity_max = 40
	pm.spread = 180
	pm.scale_min = 0.25
	pm.scale_max = 0.6
	pm.color = c
	var fade := Gradient.new()
	fade.set_color(0, Color(1, 1, 1, 1))
	fade.set_color(1, Color(1, 1, 1, 0))
	var ft := GradientTexture1D.new()
	ft.gradient = fade
	pm.color_ramp = ft
	trail.process_material = pm
	p.add_child(trail)
	var tw := create_tween()
	tw.tween_property(p, "position", to, dur).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(func() -> void:
		burst(to, c, 16)
		core.visible = false
		trail.emitting = false)
	tw.tween_interval(0.4)
	tw.tween_callback(p.queue_free)


func slash(at: Vector2, c: Color) -> void:
	# traînée en arc : Line2D à largeur et dégradé variables
	var l := Line2D.new()
	var pts := PackedVector2Array()
	var a0 := randf_range(-2.4, -1.8)
	for i in 12:
		var a := a0 + i * 0.16
		pts.append(at + Vector2(cos(a), sin(a)) * 80.0 + Vector2(-20, 40))
	l.points = pts
	l.width = 26
	var wc := Curve.new()
	wc.add_point(Vector2(0, 0))
	wc.add_point(Vector2(0.6, 1))
	wc.add_point(Vector2(1, 0.1))
	l.width_curve = wc
	var g := Gradient.new()
	g.set_color(0, Color(c, 0))
	g.set_color(1, Color(1, 1, 1, 1))
	g.add_point(0.6, c)
	l.gradient = g
	var add := CanvasItemMaterial.new()
	add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	l.material = add
	l.z_index = 60
	add_child(l)
	var tw := create_tween()
	tw.tween_property(l, "modulate:a", 0.0, 0.25).set_delay(0.06)
	tw.tween_callback(l.queue_free)


func burst(at: Vector2, c: Color, n: int) -> void:
	var p := GPUParticles2D.new()
	p.position = at
	p.amount = n
	p.lifetime = 0.5
	p.one_shot = true
	p.explosiveness = 1.0
	p.texture = glow_texture()
	var add := CanvasItemMaterial.new()
	add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	p.material = add
	var pm := ParticleProcessMaterial.new()
	pm.spread = 180
	pm.gravity = Vector3(0, 300, 0)
	pm.initial_velocity_min = 160
	pm.initial_velocity_max = 420
	pm.damping_min = 200
	pm.damping_max = 400
	pm.scale_min = 0.15
	pm.scale_max = 0.45
	pm.color = c.lightened(0.2)
	var fade := Gradient.new()
	fade.set_color(0, Color(1, 1, 1, 1))
	fade.set_color(1, Color(1, 1, 1, 0))
	var ft := GradientTexture1D.new()
	ft.gradient = fade
	pm.color_ramp = ft
	p.process_material = pm
	p.z_index = 60
	add_child(p)
	p.emitting = true
	get_tree().create_timer(0.8).timeout.connect(p.queue_free)


func ring(at: Vector2, c: Color, radius: float, dur: float, eclipse: float) -> void:
	var s := Sprite2D.new()
	var tex := GradientTexture2D.new()
	tex.width = 256
	tex.height = 256
	s.texture = tex
	s.position = at
	s.scale = Vector2.ONE * (radius * 2.0 / 256.0)
	var m := ShaderMaterial.new()
	m.shader = RADIAL
	m.set_shader_parameter("color", c)
	m.set_shader_parameter("eclipse", eclipse)
	s.material = m
	s.z_index = 55
	add_child(s)
	var tw := create_tween()
	tw.tween_method(func(v: float) -> void: m.set_shader_parameter("progress", v), 0.0, 1.0, dur)
	tw.tween_callback(s.queue_free)


func rising(at: Vector2, c: Color) -> void:
	var p := GPUParticles2D.new()
	p.position = at + Vector2(0, 40)
	p.amount = 18
	p.lifetime = 0.8
	p.one_shot = true
	p.explosiveness = 0.7
	p.texture = glow_texture()
	var add := CanvasItemMaterial.new()
	add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	p.material = add
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(50, 10, 0)
	pm.direction = Vector3(0, -1, 0)
	pm.spread = 15
	pm.gravity = Vector3.ZERO
	pm.initial_velocity_min = 120
	pm.initial_velocity_max = 220
	pm.scale_min = 0.2
	pm.scale_max = 0.4
	pm.color = c
	p.process_material = pm
	p.z_index = 60
	add_child(p)
	p.emitting = true
	get_tree().create_timer(1.2).timeout.connect(p.queue_free)


func sweep(c: Color, speed: float) -> void:
	var r := ColorRect.new()
	r.color = Color(c, 0.0)
	r.size = Vector2(1400, 900)
	r.position = Vector2(-160, 520)
	r.z_index = 54
	var add := CanvasItemMaterial.new()
	add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	r.material = add
	add_child(r)
	var tw := create_tween()
	tw.tween_property(r, "color:a", 0.22, 0.12 / speed)
	tw.tween_property(r, "color:a", 0.0, 0.35 / speed)
	tw.tween_callback(r.queue_free)
