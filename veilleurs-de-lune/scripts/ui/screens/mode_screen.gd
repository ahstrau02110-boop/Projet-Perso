class_name ModeScreen
extends BaseScreen
## Écran de mode ouvert par-dessus l'accueil (Tour, Donjons) : bouton retour,
## rafraîchi à chaque changement d'état. Les sous-classes implémentent _build_content().

signal closed_screen

var content: VBoxContainer


func _ready() -> void:
	empty_key = ""
	full_backdrop = true
	super._ready()
	# voile plus opaque : l'accueil ne doit pas transparaître
	(get_child(0) as ColorRect).color = Color(Palette.NIGHT, 0.97)
	var head := HBoxContainer.new()
	head.add_child(UiKit.button("battle.back", close_screen, false, Vector2(170, 90)))
	column.add_child(head)
	column.move_child(head, 0)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	content = VBoxContainer.new()
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	content.add_theme_constant_override("separation", 18)
	scroll.add_child(content)
	EventBus.game_state_changed.connect(refresh)
	modulate.a = 0.0
	create_tween().tween_property(self, "modulate:a", 1.0, 0.2)
	refresh()


func refresh() -> void:
	if not is_inside_tree():
		return
	for c in content.get_children():
		c.queue_free()
	_build_content()


func _build_content() -> void:
	pass


func close_screen() -> void:
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.15)
	tw.tween_callback(func() -> void:
		closed_screen.emit()
		queue_free())


## Raccourcis de mise en page partagés.
func panel() -> VBoxContainer:
	var p := GamePanel.new()
	p.animate_in = false
	content.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	return v


static func now() -> int:
	return int(BackendService.impl.server_time()["unix"])
