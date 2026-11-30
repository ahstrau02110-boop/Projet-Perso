class_name RatesPopup
extends RefCounted
## Taux affichés : base et réels (avec pity) par rareté, taux par héros, règles.


static func open(host: Node, banner_id: String) -> GamePopup:
	var b: Dictionary = GameData.loader.banners[banner_id]
	var p := GamePopup.create("summon.rates")
	var c := GachaMath.consolidated(b)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 40)
	for k in ["", "summon.rates_base", "summon.rates_consolidated"]:
		grid.add_child(UiKit.label(k, &"HintLabel"))
	for r in ["legendary", "epic", "rare", "common"]:
		var name_l := UiKit.label("rarity." + r, &"CurrencyLabel")
		name_l.add_theme_color_override("font_color", Palette.RARITY[r])
		grid.add_child(name_l)
		grid.add_child(UiKit.label(_pct(int(b["rates"][r]) / 1000.0), &"BodyLabel", false))
		grid.add_child(UiKit.label(_pct(float(c[r])), &"BodyLabel", false))
	p.content.add_child(grid)
	var rules := UiKit.label("", &"HintLabel", false)
	rules.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	rules.custom_minimum_size.x = 780
	rules.text = UiKit.tr_static("summon.rates_rules") % [_pct(int(b["soft_pity"]["step"]) / 1000.0), int(b["soft_pity"]["start"]), int(b["hard_pity"]), int(b["epic_guarantee"])]
	p.content.add_child(rules)
	p.content.add_child(UiKit.label("summon.pool", &"HeaderLabel"))
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 360)
	var list := VBoxContainer.new()
	scroll.add_child(list)
	for r in ["legendary", "epic", "rare", "common"]:
		var pool: Array = b["pool"][r]
		for hid in pool:
			var share: float = float(c[r]) / pool.size()
			if b["kind"] == "featured" and r == "legendary":
				var fs: float = c.get("featured_share", 0.5)
				share = float(c[r]) * (fs if hid == b["featured"] else (1.0 - fs) / maxf(1, pool.size() - 1))
			var l := UiKit.label("", &"BodyLabel", false)
			l.text = UiKit.tr_static("summon.per_hero") % [UiKit.tr_static(GameData.hero(hid).name_key), _pct(share)]
			l.add_theme_color_override("font_color", Palette.RARITY[r])
			list.add_child(l)
	p.content.add_child(scroll)
	host.add_child(p)
	return p


static func _pct(v: float) -> String:
	return "%s %%" % String.num(v * 100.0, 3 if v < 0.01 else 2)
