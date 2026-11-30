extends Node2D
## Scène de combat : rejoue le BattleLog produit en direct par le simulateur.
## La vue ne prend aucune décision de jeu : elle avance un curseur de temps,
## fait avancer le simulateur jusqu'au curseur et anime les événements.
## Vitesse x1/x2/x3 = Engine.time_scale ; hitstop = time_scale quasi nul pendant
## quelques ms réelles ; pause = arbre en pause (UI toujours active).

const DESIGN := Vector2(1080, 1920)
const BAND_TOP := 700.0
const ROW_STEP := 138.0
const X_FRONT := 395.0
const X_BACK := 170.0
const SPEEDS := [1, 2, 3]

var data: DataLoader
var sim: BattleSimulator
var setup: BattleSetup
var replay := false
var stage: StageDef
var cursor_ms := 0.0
var speed_index := 0
var auto_ult := true
var units: Dictionary = {}       # uid -> UnitView
var ult_buttons: Dictionary = {} # uid -> UltButton

var _ev := 0
var _ended := false
var _shake := 0.0
var _world: Node2D
var _units_layer: Node2D
var _fx: VfxDirector
var _numbers: Node2D
var _ui: CanvasLayer
var _timer_label: Label
var _speed_btn: GameButton
var _auto_btn: GameButton
var _banner: Label
var _hit_delay := 0.0
var _hit_delay_t := -1


func _ready() -> void:
	data = GameData.loader
	_build_setup()
	sim = BattleSimulator.new(data, setup)
	_build_world()
	_build_ui()
	get_viewport().size_changed.connect(_layout)
	_layout()
	Engine.time_scale = 1.0
	AudioService.play_music("music_battle")


func _exit_tree() -> void:
	Engine.time_scale = 1.0
	get_tree().paused = false


func _build_setup() -> void:
	if not Session.replay_setup.is_empty():
		setup = BattleSetup.from_dict(JsonUtil.normalize_ints(Session.replay_setup.duplicate(true)))
		replay = true
	else:
		setup = Session.build_current_setup()
	stage = data.stages[setup.stage_id] if setup.stage_id != "" else null


# ---------------------------------------------------------------- construction

func _build_world() -> void:
	_world = Node2D.new()
	add_child(_world)
	var bg := Sprite2D.new()
	bg.texture = Assets.texture(Session.battle_bg(setup))
	bg.centered = false
	bg.name = "Bg"
	_world.add_child(bg)
	_units_layer = Node2D.new()
	_units_layer.y_sort_enabled = true
	_world.add_child(_units_layer)
	_fx = VfxDirector.new()
	_world.add_child(_fx)
	_numbers = Node2D.new()
	_numbers.z_index = 100
	_world.add_child(_numbers)


func _build_ui() -> void:
	_ui = CanvasLayer.new()
	_ui.process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(_ui)
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = load(ThemeBuilder.OUTPUT)
	_ui.add_child(root)
	# barre du haut
	var top := SafeArea.new()
	top.apply_bottom = false
	top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	root.add_child(top)
	var m := MarginContainer.new()
	for side in ["left", "right", "top"]:
		m.add_theme_constant_override("margin_" + side, 24)
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_child(m)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	m.add_child(row)
	var pill := PanelContainer.new()
	pill.theme_type_variation = &"PillPanel"
	row.add_child(pill)
	var info := VBoxContainer.new()
	pill.add_child(info)
	var stage_lbl := Label.new()
	stage_lbl.theme_type_variation = &"CurrencyLabel"
	stage_lbl.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	stage_lbl.text = Session.battle_title(setup)
	if replay:
		stage_lbl.text += "  ·  " + tr("battle.replay")
	info.add_child(stage_lbl)
	_timer_label = Label.new()
	_timer_label.theme_type_variation = &"HintLabel"
	_timer_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	info.add_child(_timer_label)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(spacer)
	_auto_btn = _small_button(row, "battle.auto", _toggle_auto)
	_speed_btn = _small_button(row, "", _cycle_speed)
	_small_button(row, "battle.pause", _open_pause)
	_update_buttons()
	# bannière (ultimes, phase de boss)
	_banner = Label.new()
	_banner.theme_type_variation = &"TitleLabel"
	_banner.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_banner.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_banner.position = Vector2(-540, 380)
	_banner.size = Vector2(1080, 120)
	_banner.modulate.a = 0.0
	_banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_banner)
	# boutons d'ultime
	var bottom := SafeArea.new()
	bottom.apply_top = false
	bottom.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(bottom)
	var bm := MarginContainer.new()
	bm.add_theme_constant_override("margin_bottom", 30)
	bm.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bottom.add_child(bm)
	var ults := HBoxContainer.new()
	ults.alignment = BoxContainer.ALIGNMENT_CENTER
	ults.add_theme_constant_override("separation", 14)
	ults.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bm.add_child(ults)
	# les uid des héros sont 1..n dans l'ordre de team_a (attribution séquentielle du simulateur)
	for i in setup.team_a.size():
		var spec: Dictionary = setup.team_a[i]
		if spec["kind"] != "hero":
			continue
		var h: HeroDef = data.heroes[spec["id"]]
		var b := UltButton.new()
		b.uid = i + 1
		b.hero_name_key = h.name_key
		var ult: SkillDef = data.skills[h.skills["ultimate"]]
		b.icon = Assets.texture(ult.icon)
		b.requested.connect(_request_ult)
		ults.add_child(b)
		ult_buttons[b.uid] = b


func _small_button(parent: Control, key: String, cb: Callable) -> GameButton:
	var b := GameButton.new()
	b.theme_type_variation = &"SecondaryButton"
	b.text = key
	b.custom_minimum_size = Vector2(150, 96)
	b.add_theme_font_size_override("font_size", 30)
	b.pressed.connect(cb)
	parent.add_child(b)
	return b


func _layout() -> void:
	var vp := get_viewport_rect().size
	var k := vp.x / DESIGN.x
	_world.scale = Vector2(k, k)
	var visible_h := vp.y / k
	_world.position.y = (visible_h - DESIGN.y) * 0.5 * k
	var bg: Sprite2D = _world.get_node("Bg")
	var s := maxf(DESIGN.x / bg.texture.get_width(), visible_h / bg.texture.get_height())
	bg.scale = Vector2(s, s)
	bg.position = Vector2((DESIGN.x - bg.texture.get_width() * s) / 2, -(visible_h - DESIGN.y) / 2)


func slot_position(team: int, slot: int) -> Vector2:
	var col: int = BattleUnit.SLOT_COLUMN[slot]
	var x := (X_FRONT if slot <= 1 else X_BACK) + (12.0 if col % 2 == 1 else 0.0)
	if team == 1:
		x = DESIGN.x - x
	return Vector2(x, BAND_TOP + col * ROW_STEP)


# ---------------------------------------------------------------- boucle

func _process(delta: float) -> void:
	if _ended and _ev >= sim.log.events.size():
		return
	cursor_ms += delta * 1000.0
	while not sim.finished and sim.t_ms <= cursor_ms:
		sim.step()
		if auto_ult and not replay:
			_auto_inputs()
	var evs := sim.log.events
	while _ev < evs.size() and float(evs[_ev]["t"]) <= cursor_ms:
		_dispatch(evs[_ev])
		_ev += 1
	if true:
		var left := maxi(0, int(ceil((setup.max_ms - minf(cursor_ms, sim.t_ms)) / 1000.0)))
		_timer_label.text = tr("battle.time") % left
	_update_shake(delta)


func _auto_inputs() -> void:
	for uid in ult_buttons:
		if sim.auto_ult_wanted(uid):
			sim.queue_input(uid)


func _request_ult(uid: int) -> void:
	if replay or sim.finished:
		return
	sim.queue_input(uid)


# ---------------------------------------------------------------- événements

func _dispatch(e: Dictionary) -> void:
	var d: Dictionary = e["data"]
	match e["type"]:
		BattleLog.SPAWN, BattleLog.SUMMON:
			var v := UnitView.new()
			_units_layer.add_child(v)
			v.setup(e, data)
			v.position = slot_position(int(d["team"]), int(d["slot"]))
			if d.get("is_boss", false):
				# le boss occupe le centre de sa moitié de terrain
				v.position = Vector2(DESIGN.x - 270.0 if int(d["team"]) == 1 else 270.0, BAND_TOP + 2.6 * ROW_STEP)
			units[e["dst"]] = v
			if e["type"] == BattleLog.SUMMON:
				_fx.burst(v.center(), Palette.CYAN, 30)
				v.modulate.a = 0.0
				create_tween().tween_property(v, "modulate:a", 1.0, 0.3)
		BattleLog.ACTION_START:
			var u: UnitView = units.get(e["src"])
			if u:
				var target: Variant = _guess_target(u)
				u.play_action(d["kind"], target, maxf(0.25, float(d["lock_ms"]) / 1000.0))
				if d["kind"] == "ultimate":
					_ult_cinematic(u, d["skill"])
		BattleLog.SKILL_RESOLVE:
			_on_resolve(e)
		BattleLog.HIT:
			_later(e, func() -> void: _on_hit(e))
		BattleLog.MISS:
			var t: UnitView = units.get(e["dst"])
			if t:
				DamageNumber.spawn(_numbers, t.head_pos(), tr("battle.miss"), "miss")
		BattleLog.HEAL:
			_later(e, func() -> void:
				var t2: UnitView = units.get(e["dst"])
				if t2:
					t2.set_hp(int(d["hp"]))
					t2.play_heal()
					if int(d["effective"]) > 0:
						DamageNumber.spawn(_numbers, t2.head_pos(), "+" + NumberFormat.compact(int(d["effective"])), "heal"))
		BattleLog.SHIELD_GAIN:
			var t3: UnitView = units.get(e["dst"])
			if t3:
				t3.set_shield(int(d["total"]))
				DamageNumber.spawn(_numbers, t3.head_pos() + Vector2(0, 30), "+" + NumberFormat.compact(int(d["amount"])), "shield")
		BattleLog.SHIELD_BREAK:
			var t4: UnitView = units.get(e["dst"])
			if t4:
				t4.set_shield(0)
				_fx.burst(t4.center(), Palette.CYAN, 20)
		BattleLog.STATUS_APPLY:
			var t5: UnitView = units.get(e["dst"])
			if t5:
				t5.add_status(d["status"], data)
		BattleLog.STATUS_EXPIRE, BattleLog.STATUS_REMOVE:
			var t6: UnitView = units.get(e["dst"])
			if t6:
				t6.remove_status(d["status"])
				if e["type"] == BattleLog.STATUS_REMOVE:
					_fx.rising(t6.center(), Palette.GOLD)
		BattleLog.ENERGY:
			var t7: UnitView = units.get(e["dst"])
			if t7:
				t7.set_energy(int(d["value"]))
			var b: UltButton = ult_buttons.get(e["dst"])
			if b:
				b.set_energy(int(d["value"]))
		BattleLog.EXECUTE:
			var t8: UnitView = units.get(e["dst"])
			if t8:
				DamageNumber.spawn(_numbers, t8.head_pos(), tr("battle.execute"), "execute")
				_fx.burst(t8.center(), Palette.PINK, 40)
				_add_shake(0.5)
				_hitstop(0.09)
		BattleLog.DEATH:
			var t9: UnitView = units.get(e["dst"])
			if t9:
				t9.play_death()
			var b2: UltButton = ult_buttons.get(e["dst"])
			if b2:
				b2.set_dead()
		BattleLog.PHASE_CHANGE:
			var t10: UnitView = units.get(e["dst"])
			if t10:
				t10.enter_phase(d.get("asset_state", "normal"))
				_show_banner(tr("battle.phase2"), Palette.PINK)
				_add_shake(0.9)
				_hitstop(0.15)
		BattleLog.BATTLE_END:
			_on_end(d)


## Le premier ennemi vivant le plus proche (pour orienter l'élan de l'attaque).
func _guess_target(u: UnitView) -> Variant:
	var best: UnitView = null
	for k in units:
		var o: UnitView = units[k]
		if o.alive and o.team != u.team:
			if best == null or o.position.distance_to(u.position) < best.position.distance_to(u.position):
				best = o
	return best.global_position if best else null


func _on_resolve(e: Dictionary) -> void:
	var d: Dictionary = e["data"]
	var caster: UnitView = units.get(e["src"])
	var sk: SkillDef = data.skills.get(d["skill"])
	if caster == null or sk == null:
		return
	var targets: Array[Vector2] = []
	for uid in d["targets"]:
		var t: UnitView = units.get(int(uid))
		if t:
			targets.append(_fx.to_local(t.center()))
	var vfx: String = sk.presentation.get("vfx", "")
	_hit_delay = 0.0
	if vfx != "" and not targets.is_empty():
		_hit_delay = _fx.play(vfx, _fx.to_local(caster.center()), targets, 1.0)
		_hit_delay_t = int(e["t"])
	if sk.presentation.has("sfx"):
		AudioService.play_sfx(String(sk.presentation["sfx"]), 0.04)
	var shake := float(sk.presentation.get("shake", 0.0))
	if shake > 0.0:
		_add_shake(shake)
	var hs := int(sk.presentation.get("hitstop_ms", 0))
	if hs > 0:
		_hitstop(hs / 1000.0)


## Diffère les effets d'impact de la durée de vol du projectile du même instant.
func _later(e: Dictionary, cb: Callable) -> void:
	if _hit_delay > 0.0 and int(e["t"]) == _hit_delay_t and e["data"].get("source", "skill") == "skill":
		get_tree().create_timer(_hit_delay, false).timeout.connect(cb)
	else:
		cb.call()


func _on_hit(e: Dictionary) -> void:
	var d: Dictionary = e["data"]
	var t: UnitView = units.get(e["dst"])
	if t == null:
		return
	t.set_hp(int(d["hp"]))
	t.set_shield(int(d["shield"]))
	var crit: bool = d["crit"]
	var kind := "crit" if crit else ("dot" if d["source"] == "status" else "normal")
	var txt := NumberFormat.compact(int(d["amount"]))
	DamageNumber.spawn(_numbers, t.head_pos() + Vector2(randf_range(-20, 20), 0), txt, kind)
	if d["source"] == "skill":
		t.play_hit(crit)
	if crit:
		_add_shake(0.25)
		_hitstop(0.05)


func _ult_cinematic(u: UnitView, skill_id: String) -> void:
	var sk: SkillDef = data.skills.get(skill_id)
	if sk and u.team == 0:
		_show_banner(tr(sk.name_key), Palette.GOLD)
	var flash := ColorRect.new()
	flash.color = Color(Palette.VIOLET, 0.0)
	flash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ui.add_child(flash)
	var tw := create_tween()
	tw.tween_property(flash, "color:a", 0.35, 0.08)
	tw.tween_property(flash, "color:a", 0.0, 0.35)
	tw.tween_callback(flash.queue_free)
	_hitstop(0.12)


func _show_banner(text_value: String, c: Color) -> void:
	_banner.text = text_value
	_banner.add_theme_color_override("font_color", c)
	_banner.scale = Vector2(0.6, 0.6)
	_banner.pivot_offset = _banner.size / 2
	var tw := create_tween().set_parallel()
	tw.tween_property(_banner, "modulate:a", 1.0, 0.12)
	tw.tween_property(_banner, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.chain().tween_property(_banner, "modulate:a", 0.0, 0.4).set_delay(0.7)


# ---------------------------------------------------------------- juice

func _add_shake(amount: float) -> void:
	_shake = minf(1.2, _shake + Prefs.motion(amount))


func _update_shake(delta: float) -> void:
	if _shake <= 0.0:
		_world.position.x = 0.0
		return
	_shake = maxf(0.0, _shake - delta * 2.5)
	var a := _shake * _shake * 22.0
	_world.position.x = randf_range(-a, a)
	_world.position.y += randf_range(-a, a) * 0.3


## Hitstop : quasi-arrêt du temps pendant `seconds` réelles, puis retour à la vitesse.
func _hitstop(seconds: float) -> void:
	if Prefs.reduce_motion:
		return
	Engine.time_scale = 0.05
	get_tree().create_timer(seconds, true, false, true).timeout.connect(func() -> void:
		Engine.time_scale = SPEEDS[speed_index] if not get_tree().paused else 1.0)


# ---------------------------------------------------------------- UI

func _cycle_speed() -> void:
	speed_index = (speed_index + 1) % SPEEDS.size()
	Engine.time_scale = SPEEDS[speed_index]
	_update_buttons()


func _toggle_auto() -> void:
	auto_ult = not auto_ult
	_update_buttons()


func _update_buttons() -> void:
	_speed_btn.text = tr("battle.speed") % SPEEDS[speed_index]
	_speed_btn.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_auto_btn.text = "battle.auto" if auto_ult else "battle.manual"
	_auto_btn.theme_type_variation = &"Button" if auto_ult else &"SecondaryButton"


func _open_pause() -> void:
	if _ended:
		return
	get_tree().paused = true
	Engine.time_scale = 1.0
	var p := GamePopup.create("battle.pause")
	p.process_mode = Node.PROCESS_MODE_ALWAYS
	var resume := GameButton.new()
	resume.text = "battle.resume"
	resume.custom_minimum_size = Vector2(0, 130)
	resume.pressed.connect(p.close)
	p.content.add_child(resume)
	var quit := GameButton.new()
	quit.theme_type_variation = &"SecondaryButton"
	quit.text = "battle.quit"
	quit.custom_minimum_size = Vector2(0, 130)
	quit.pressed.connect(func() -> void:
		get_tree().paused = false
		Session.back_to_main())
	p.content.add_child(quit)
	p.closed.connect(func() -> void:
		get_tree().paused = false
		Engine.time_scale = SPEEDS[speed_index])
	_ui.get_child(0).add_child(p)


func _on_end(d: Dictionary) -> void:
	_ended = true
	var won := int(d["winner"]) == BattleSimulator.TEAM_A
	var res := {"won": won, "first_clear": false}
	if not replay and setup.mode == "arena":
		res = await Session.report_arena(BattleSetup.from_dict(sim.log.setup), won, sim.log.digest())
	elif not replay:
		res = Session.report_result(setup, won)
	await get_tree().create_timer(1.1, false).timeout
	Engine.time_scale = 1.0
	_show_result(won, d.get("reason", ""), res)


func _show_result(won: bool, reason: String, res: Dictionary) -> void:
	var p := GamePopup.create("battle.victory" if won else "battle.defeat", false)
	p.process_mode = Node.PROCESS_MODE_ALWAYS
	if not won and reason == "timeout":
		var lt := Label.new()
		lt.theme_type_variation = &"BodyLabel"
		lt.text = "battle.timeout"
		lt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		p.content.add_child(lt)
	if res.has("delta"):
		var dl := Label.new()
		dl.theme_type_variation = &"HeaderLabel"
		dl.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		dl.text = tr("arena.rating_change") % [int(res["rating"]), ("+%d" % res["delta"]) if int(res["delta"]) >= 0 else str(res["delta"])]
		dl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		p.content.add_child(dl)
	if String(res.get("error", "")) != "":
		var el := Label.new()
		el.theme_type_variation = &"BodyLabel"
		el.text = "arena.result_error"
		el.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		el.add_theme_color_override("font_color", Palette.PINK)
		p.content.add_child(el)
	var granted: Dictionary = res.get("granted", {})
	if won and not granted.is_empty():
		var lr := Label.new()
		lr.theme_type_variation = &"HeaderLabel"
		lr.text = "battle.first_clear" if setup.mode == "campaign" else "battle.rewards"
		lr.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		p.content.add_child(lr)
		p.content.add_child(RewardStrip.create(granted))
	for f in res.get("unlocked", PackedStringArray()):
		var lu := Label.new()
		lu.theme_type_variation = &"BodyLabel"
		lu.text = tr("unlock.new") % tr("feature." + f)
		lu.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		lu.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lu.add_theme_color_override("font_color", Palette.CYAN)
		p.content.add_child(lu)
	var next := Session.next_battle(setup) if won and not replay else {}
	# pendant l'onboarding : retour à l'accueil (le guide reprend la main)
	if Onboarding.is_active():
		next = {}
	if not next.is_empty():
		_result_button(p, "battle.next", &"Button", func() -> void: Session.start_battle(next["mode"], next["id"]))
	if not replay and setup.mode != "arena" and (not won or setup.mode == "campaign"):
		_result_button(p, "battle.retry", &"Button" if not won else &"SecondaryButton", func() -> void: Session.start_battle(setup.mode, setup.context_id))
	_result_button(p, "battle.replay", &"SecondaryButton", Session.start_replay)
	_result_button(p, "battle.back", &"SecondaryButton", Session.back_to_main)
	_ui.get_child(0).add_child(p)
	AudioService.play_sfx("battle_victory" if won else "battle_defeat")


func _result_button(p: GamePopup, key: String, variation: StringName, cb: Callable) -> void:
	var b := GameButton.new()
	b.text = key
	b.theme_type_variation = variation
	b.custom_minimum_size = Vector2(0, 120)
	b.pressed.connect(cb)
	p.content.add_child(b)
