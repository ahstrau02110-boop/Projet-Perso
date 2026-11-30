extends Node
## Autoload : onboarding guidé. Relie les événements de jeu (EventBus.tutorial_event,
## changements d'écran) à OnboardingFlow et pilote l'overlay sur l'écran principal.

var _overlay: TutorialOverlay


func _ready() -> void:
	EventBus.tutorial_event.connect(_on_event)
	EventBus.screen_changed.connect(func(id: StringName) -> void: _on_event("screen:" + String(id)))


func flow() -> OnboardingFlow:
	return OnboardingFlow.new(GameData.loader)


func is_active() -> bool:
	return SaveService.is_ready() and flow().is_active(SaveService.game())


func current() -> Dictionary:
	return flow().current(SaveService.game()) if SaveService.is_ready() else {}


## Appelé par l'écran principal : rattrapage puis affichage de l'étape courante.
func attach(host: Node) -> void:
	if not SaveService.is_ready():
		return
	flow().catch_up(SaveService.game(), GachaService.new(GameData.loader))
	if not is_active():
		return
	_overlay = TutorialOverlay.new()
	_overlay.tapped.connect(_on_tap)
	_overlay.skip_requested.connect(_on_skip)
	host.add_child(_overlay)
	_refresh()


## Masque l'overlay pendant une cinématique (invocation) qui doit rester interactive.
func suspend(on: bool) -> void:
	if _overlay and is_instance_valid(_overlay):
		_overlay.visible = not on


func _on_event(id: String) -> void:
	if not is_active():
		return
	if flow().handle(SaveService.game(), id):
		_after_change()


func _on_tap() -> void:
	if flow().tap(SaveService.game()):
		_after_change()


func _on_skip() -> void:
	var p := GamePopup.create("tutorial.skip_title")
	var l := UiKit.label("tutorial.skip_body", &"BodyLabel")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(l)
	p.content.add_child(UiKit.button("common.confirm", func() -> void:
		p.close()
		flow().skip(SaveService.game())
		Analytics.log_event("tutorial_skip")
		_after_change(), true))
	_overlay.add_child(p)


func _after_change() -> void:
	SaveService.commit()
	SaveService.save_now()
	_refresh()


func _refresh() -> void:
	if _overlay == null or not is_instance_valid(_overlay):
		return
	if not is_active():
		Analytics.log_event("tutorial_complete")
		_overlay.queue_free()
		_overlay = null
		return
	var st := current()
	Analytics.log_event("tutorial_step", {"step": st["id"]})
	_overlay.show_step(st)
