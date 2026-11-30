class_name LeaderboardPopup
extends RefCounted
## Classements (arène : cote ; tour : étage record) — 50 premiers + rang du joueur.


static func open(host: Node, kind: String) -> void:
	var path := "/v1/arena/leaderboard" if kind == "arena" else "/v1/leaderboard/tower"
	var r: Dictionary = await BackendService.call_api("GET", path)
	if not is_instance_valid(host) or not host.is_inside_tree():
		return
	var p := GamePopup.create("leaderboard.%s" % kind)
	if not r["ok"]:
		p.content.add_child(UiKit.label("social.offline", &"HintLabel"))
		host.add_child(p)
		return
	var me := UiKit.label("", &"CurrencyLabel", false)
	var mine: Dictionary = r["me"]
	me.text = UiKit.tr_static("leaderboard.me") % int(mine["rank"]) if int(mine["rank"]) > 0 else UiKit.tr_static("arena.unranked")
	p.content.add_child(me)
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 900)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	p.content.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(list)
	for e in r["top"]:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 16)
		var rank := UiKit.label("", &"CurrencyLabel", false)
		rank.text = "#%d" % int(e["rank"])
		rank.custom_minimum_size.x = 110
		row.add_child(rank)
		var name_l := UiKit.label("", &"BodyLabel", false)
		name_l.text = String(e["name"])
		name_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(name_l)
		var val := UiKit.label("", &"CurrencyLabel", false)
		val.text = str(int(e["rating"])) if kind == "arena" else UiKit.tr_static("tower.floor") % int(e["floor"])
		row.add_child(val)
		if bool(e.get("me", false)):
			for c in row.get_children():
				(c as Label).add_theme_color_override("font_color", Palette.GOLD)
		list.add_child(row)
	host.add_child(p)
