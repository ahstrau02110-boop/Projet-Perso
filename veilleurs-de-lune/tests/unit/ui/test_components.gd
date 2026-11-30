extends GutTest
## Composants UI : instanciation, signaux, formats.


func test_format_compact() -> void:
	Loc.set_locale("en")
	assert_eq(NumberFormat.compact(999), "999")
	assert_eq(NumberFormat.compact(12345), "12,345")
	assert_eq(NumberFormat.compact(123456), "123K")
	assert_eq(NumberFormat.compact(1234567), "1.2M")
	assert_eq(NumberFormat.compact(2000000), "2M")
	assert_eq(NumberFormat.compact(-1500), "-1,500")
	Loc.set_locale("fr")
	assert_eq(NumberFormat.compact(1234567), "1,2M")
	assert_eq(NumberFormat.compact(12345), "12 345")


func test_navbar_selection_et_signal() -> void:
	var nav := NavBar.new()
	add_child_autofree(nav)
	var tabs: Array[Dictionary] = [
		{"id": &"a", "label_key": "nav.heroes", "icon": "UI-04"},
		{"id": &"b", "label_key": "nav.shop", "icon": "UI-08"},
	]
	watch_signals(nav)
	nav.setup(tabs, 0)
	assert_signal_emitted_with_parameters(nav, "tab_selected", [&"a", 0])
	nav.select(1)
	assert_eq(nav.selected, 1)
	assert_signal_emit_count(nav, "tab_selected", 2)
	nav.select(1)
	assert_signal_emit_count(nav, "tab_selected", 2, "re-sélection ignorée")


func test_currency_pill_suit_les_changements() -> void:
	var pill := CurrencyPill.new()
	pill.currency_id = "gems"
	add_child_autofree(pill)
	EventBus.currencies_changed.emit({"gems": 777})
	await wait_seconds(0.8)
	assert_eq(pill._label.text, NumberFormat.compact(777))


func test_rarity_frame_shader_selon_rarete() -> void:
	var f := RarityFrame.new()
	add_child_autofree(f)
	assert_null(f._frame.material)
	f.rarity = "legendary"
	assert_not_null(f._frame.material)


func test_popup_ouverture_fermeture() -> void:
	var p := GamePopup.create("popup.settings.title")
	add_child(p)
	var state := {"closed": false}
	p.closed.connect(func() -> void: state["closed"] = true)
	await wait_seconds(0.4)
	p.close()
	await wait_seconds(0.4)
	assert_true(state["closed"], "signal closed émis")
	assert_false(is_instance_valid(p), "popup libérée")


func test_ecran_principal_se_construit() -> void:
	SaveService.save_path = "user://test_ui/profile.vdls"
	SaveService.boot(GameData.rules()["new_player"], {"orme": 3}, [{"hero": "orme", "slot": 0}])
	var main: Control = load("res://scenes/main/main.tscn").instantiate()
	add_child_autofree(main)
	await wait_process_frames(3)
	assert_eq(main.nav.tabs.size(), 5)
	assert_eq(main.decor.layers.size(), 6)
	main.nav.select(2)
	await wait_seconds(0.5)
	assert_eq(main._current.screen_id, &"summon")


func test_safe_area_sans_ecran() -> void:
	var r := SafeArea.compute_insets(get_viewport())
	assert_true(r.position.x >= 0 and r.position.y >= 0)


func test_ecrans_p3_se_construisent() -> void:
	SaveService.save_path = "user://test_ui/profile.vdls"
	SaveService.boot(GameData.rules()["new_player"], {"orme": 3, "selene": 4}, [{"hero": "orme", "slot": 0}])
	var s := SummonScreen.make()
	add_child_autofree(s)
	await wait_process_frames(3)
	assert_not_null(s.column)
	var h := HeroesScreen.make()
	add_child_autofree(h)
	await wait_process_frames(3)
	assert_eq(h._grid.get_child_count(), GameData.loader.heroes.size(), "collection complète, non obtenus compris")
	var p := FormationEditor.open(self)
	await wait_process_frames(2)
	assert_not_null(p)
	p.queue_free()
	var r := RatesPopup.open(self, "featured_neree")
	await wait_process_frames(2)
	r.queue_free()
