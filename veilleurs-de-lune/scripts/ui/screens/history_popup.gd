class_name HistoryPopup
extends RefCounted
## Historique des invocations (100 dernières), le plus récent d'abord.


static func open(host: Node) -> GamePopup:
	var p := GamePopup.create("summon.history")
	var hist: Array = GachaService.gacha_state(SaveService.game())["history"]
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 900)
	var list := VBoxContainer.new()
	scroll.add_child(list)
	if hist.is_empty():
		list.add_child(UiKit.label("summon.empty_history", &"HintLabel"))
	for e in hist:
		var row := HBoxContainer.new()
		var n := UiKit.label(GameData.hero(e["hero"]).name_key, &"CurrencyLabel")
		n.add_theme_color_override("font_color", Palette.RARITY[e["rarity"]])
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(n)
		var b := UiKit.label(GameData.loader.banners[e["banner"]]["name_key"], &"HintLabel")
		row.add_child(b)
		var t := UiKit.label("", &"HintLabel", false)
		t.text = "  #%d" % int(e["pity"])
		row.add_child(t)
		list.add_child(row)
	p.content.add_child(scroll)
	host.add_child(p)
	return p
