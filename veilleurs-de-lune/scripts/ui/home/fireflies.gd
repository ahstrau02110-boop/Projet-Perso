class_name Fireflies
extends GPUParticles2D
## Lucioles : points lumineux additifs qui dérivent avec turbulence, apparition
## et extinction en douceur. Zone d'émission en coordonnées relatives (0..1).

var area := Rect2(0, 0, 1, 1)


static func create(rel_area: Rect2, count: int, size_scale: float) -> Fireflies:
	var f := Fireflies.new()
	f.area = rel_area
	f.amount = count
	f.lifetime = 7.0
	f.preprocess = 7.0
	f.randomness = 0.5
	f.texture = _glow_texture()
	var mat := CanvasItemMaterial.new()
	mat.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	f.material = mat
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.direction = Vector3(0, -1, 0)
	pm.spread = 180.0
	pm.initial_velocity_min = 6.0
	pm.initial_velocity_max = 24.0
	pm.gravity = Vector3(0, -4, 0)
	pm.turbulence_enabled = true
	pm.turbulence_noise_strength = 6.0
	pm.turbulence_noise_scale = 3.0
	pm.turbulence_influence_min = 0.05
	pm.turbulence_influence_max = 0.15
	pm.scale_min = 0.35 * size_scale
	pm.scale_max = 0.9 * size_scale
	var ramp := Gradient.new()
	ramp.set_offset(0, 0.0)
	ramp.set_color(0, Color(Palette.CYAN, 0.0))
	ramp.set_offset(1, 1.0)
	ramp.set_color(1, Color(Palette.CYAN, 0.0))
	ramp.add_point(0.2, Color(Palette.CYAN, 1.0))
	ramp.add_point(0.5, Color(0.75, 1.0, 0.95, 0.9))
	ramp.add_point(0.8, Color(Palette.GOLD, 0.8))
	var gt := GradientTexture1D.new()
	gt.gradient = ramp
	pm.color_ramp = gt
	f.process_material = pm
	return f


func _ready() -> void:
	get_parent().resized.connect(_layout)
	_layout()


func _layout() -> void:
	var host := get_parent() as Control
	if host == null:
		return
	var s := host.size
	position = Vector2(s.x * (area.position.x + area.size.x / 2), s.y * (area.position.y + area.size.y / 2))
	var pm := process_material as ParticleProcessMaterial
	pm.emission_box_extents = Vector3(s.x * area.size.x / 2, s.y * area.size.y / 2, 0)
	visibility_rect = Rect2(-s.x, -s.y, s.x * 2, s.y * 2)


static func _glow_texture() -> GradientTexture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	g.add_point(0.15, Color(1, 1, 1, 0.9))
	g.add_point(0.4, Color(1, 1, 1, 0.25))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 48
	t.height = 48
	return t
