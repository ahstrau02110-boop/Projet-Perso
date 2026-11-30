extends GutTest
## Overlay du tutoriel : découpe autour de l'élément ciblé, appui « tap », bulle seule
## quand l'élément est absent.


func _target(anchor_id: String, rect: Rect2) -> Button:
	var b := Button.new()
	b.position = rect.position
	b.size = rect.size
	get_tree().root.add_child(b)
	autofree(b)
	TutorialAnchor.mark(b, anchor_id)
	return b


func _overlay() -> TutorialOverlay:
	var o := TutorialOverlay.new()
	get_tree().root.add_child(o)
	autofree(o)
	return o


func test_trou_autour_de_la_cible() -> void:
	_target("test:target", Rect2(300, 900, 400, 120))
	var o := _overlay()
	o.show_step({"id": "x", "text_key": "tutorial.first_fight", "advance": "event", "event": "e", "anchor": "test:target"})
	await wait_process_frames(3)
	var top: ColorRect = o._dims[0]
	var bottom: ColorRect = o._dims[1]
	assert_true(top.visible)
	assert_almost_eq(top.size.y, 900.0 - TutorialOverlay.PAD, 0.5, "le voile s'arrête au-dessus de la cible")
	assert_almost_eq(bottom.position.y, 1020.0 + TutorialOverlay.PAD, 0.5)
	assert_false(o._catcher.visible, "étape d'action : l'appui passe à travers le trou")
	assert_true(o._hand.visible)


func test_etape_tap_capte_l_appui() -> void:
	var o := _overlay()
	o.show_step({"id": "x", "text_key": "tutorial.welcome", "advance": "tap"})
	await wait_process_frames(2)
	assert_true(o._catcher.visible)
	watch_signals(o)
	o._catcher.pressed.emit()
	assert_signal_emitted(o, "tapped")


func test_cible_absente_bulle_seule() -> void:
	var o := _overlay()
	o.show_step({"id": "x", "text_key": "tutorial.level_up", "advance": "event", "event": "e", "anchor": "test:absent"})
	await wait_process_frames(2)
	assert_false(o._dims[0].visible, "sans cible : aucun voile bloquant")
	assert_false(o._hand.visible)
	assert_true(o._bubble.visible)
