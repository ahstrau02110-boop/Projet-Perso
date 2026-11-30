class_name ParallaxDecor
extends Control
## Décor d'accueil en 6 plans (BG-01..06). Chaque plan est un peu plus grand que
## l'écran (marge 5 %) et se décale selon sa profondeur :
##  - glisser au doigt (ressort qui ramène au centre au relâchement),
##  - inclinaison gyroscopique (gravité lissée, désactivable dans les paramètres),
##  - léger mouvement de respiration permanent.
## Les lucioles (particules) sont insérées entre les plans 4 et 5, et devant le 6.

const LAYERS: Array[String] = ["BG-01", "BG-02", "BG-03", "BG-04", "BG-05", "BG-06"]
const DEPTH: Array[float] = [0.06, 0.14, 0.26, 0.4, 0.58, 0.9]
const ASPECT := 16.0 / 9.0       # hauteur / largeur des plans peints
const MARGIN := 0.06          # surdimensionnement de chaque plan (>= 5 % demandé)
const DRAG_RANGE := 260.0     # px de glisser pour atteindre le décalage max
const SPRING := 5.0           # retour au centre après relâchement
const FOLLOW := 10.0          # lissage de la position affichée
const GYRO_GAIN := 0.9

var layers: Array[TextureRect] = []
## point d'ancrage du héros (enfant du plan 6, suit sa parallaxe)
var hero_anchor: Control

var _drag := Vector2.ZERO        # -1..1
var _dragging := false
var _gyro := Vector2.ZERO
var _current := Vector2.ZERO
var _time := 0.0
var _gyro_enabled := true


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true
	for i in LAYERS.size():
		var tr := TextureRect.new()
		tr.texture = Assets.texture(LAYERS[i])
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(tr)
		layers.append(tr)
		if i == 3:
			add_child(Fireflies.create(Rect2(0.0, 0.25, 1.0, 0.45), 40, 0.8))
	add_child(Fireflies.create(Rect2(0.0, 0.55, 1.0, 0.45), 26, 1.25))
	hero_anchor = HeroPlatformSlot.new()
	layers[5].add_child(hero_anchor)
	resized.connect(_layout)
	EventBus.settings_changed.connect(func(s: Dictionary) -> void: _gyro_enabled = s.get("gyro", true))
	if SaveService.is_ready():
		_gyro_enabled = SaveService.get_setting("gyro") != false
	_layout()


## Ciel (plan 1) : couvre tout l'écran. Plans 2-6 : calés sur la largeur et ancrés
## en bas, pour que les écrans plus hauts que 9:16 (jusqu'à 21:9) dévoilent plus de
## ciel au lieu de zoomer le décor.
func _layout() -> void:
	var w := size.x * (1.0 + MARGIN * 2.0)
	var h := maxf(w * ASPECT, size.y * (1.0 + MARGIN * 2.0))
	layers[0].size = Vector2(maxf(w, h / ASPECT), h)
	for i in range(1, layers.size()):
		layers[i].size = Vector2(w, w * ASPECT)
	_apply()


func _process(delta: float) -> void:
	_time += delta
	if not _dragging:
		_drag = _drag.lerp(Vector2.ZERO, clampf(SPRING * delta, 0, 1))
	if _gyro_enabled and not Prefs.reduce_motion and OS.has_feature("mobile"):
		var g := Input.get_gravity()
		if g.length_squared() > 0.01:
			var target := Vector2(clampf(g.x / 4.0, -1, 1), clampf((g.y + 7.0) / 5.0, -1, 1)) * GYRO_GAIN
			_gyro = _gyro.lerp(target, clampf(4.0 * delta, 0, 1))
	else:
		_gyro = _gyro.lerp(Vector2.ZERO, clampf(4.0 * delta, 0, 1))
	var breathe := Vector2(sin(_time * 0.35), cos(_time * 0.27)) * Prefs.motion(0.12)
	var target_off := (_drag + _gyro + breathe).limit_length(1.0)
	_current = _current.lerp(target_off, clampf(FOLLOW * delta, 0, 1))
	_apply()


func _apply() -> void:
	var max_off := size.x * MARGIN * Vector2.ONE
	for i in layers.size():
		var off := -_current * max_off * DEPTH[i] / DEPTH[DEPTH.size() - 1]
		var base := Vector2(-max_off.x, size.y + max_off.y - layers[i].size.y)
		if i == 0:
			base = (size - layers[0].size) / 2
		layers[i].position = base + off


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		_dragging = event.pressed
	elif event is InputEventScreenDrag:
		_dragging = true
		_drag = (_drag + event.relative / DRAG_RANGE).limit_length(1.0)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		_dragging = event.pressed
	elif event is InputEventMouseMotion and _dragging and not DisplayServer.is_touchscreen_available():
		_drag = (_drag + event.relative / DRAG_RANGE).limit_length(1.0)
