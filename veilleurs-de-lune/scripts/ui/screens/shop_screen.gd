class_name ShopScreen
extends BaseScreen
## Boutique : marché du jour (rafraîchissable), offres, packs de gemmes (premier achat
## doublé), vidéo récompensée optionnelle. Aucun achat n'est requis pour progresser.

var _content: VBoxContainer
var _busy := false


static func make() -> ShopScreen:
	var s := ShopScreen.new()
	s.screen_id = &"shop"
	s.title_key = "screen.shop.title"
	s.empty_key = ""
	s.full_backdrop = true
	return s


func _ready() -> void:
	super._ready()
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_content = VBoxContainer.new()
	_content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_content.add_theme_constant_override("separation", 18)
	scroll.add_child(_content)
	EventBus.game_state_changed.connect(_refresh)
	_refresh()


func _refresh() -> void:
	if not is_inside_tree():
		return
	for c in _content.get_children():
		c.queue_free()
	var shop := ShopService.new(GameData.loader)
	var gs := SaveService.game()
	var t := ModeScreen.now()
	_market(shop, gs, t)
	_packs(shop, gs, t)
	_ad(shop, gs, t)


func _section(title_key: String) -> VBoxContainer:
	var p := GamePanel.new()
	p.animate_in = false
	_content.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	v.add_child(UiKit.label(title_key, &"HeaderLabel"))
	return v


# ---------------------------------------------------------------- marché

func _market(shop: ShopService, gs: GameState, t: int) -> void:
	var v := _section("shop.market")
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	v.add_child(grid)
	var offers := shop.market(gs, t)
	for i in offers.size():
		grid.add_child(_offer_card(shop, gs, offers[i], i, t))
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	v.add_child(row)
	var left := shop.refreshes_left(gs, t)
	var info := UiKit.label("", &"HintLabel", false)
	info.text = tr("shop.refreshes") % left
	row.add_child(info)
	if left > 0:
		row.add_child(UiKit.cost_row({"gems": shop.refresh_cost(gs, t)}, gs))
		row.add_child(UiKit.button("shop.refresh", func() -> void:
			if shop.refresh_market(SaveService.game(), ModeScreen.now())["error"] != ShopService.Err.OK:
				UiKit.toast(self, "summon.not_enough")
				return
			SaveService.commit(), false, Vector2(260, 90)))


func _offer_card(shop: ShopService, gs: GameState, o: Dictionary, index: int, t: int) -> Control:
	var p := PanelContainer.new()
	p.theme_type_variation = &"PillPanel"
	p.custom_minimum_size = Vector2(276, 0)
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 8)
	p.add_child(v)
	v.add_child(RewardStrip.create(Rewards.flatten(o["grant"])))
	if int(o.get("discount", 0)) > 0:
		var d := UiKit.label("", &"HintLabel", false)
		d.text = tr("shop.discount") % int(o["discount"])
		d.add_theme_color_override("font_color", Palette.PINK)
		d.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(d)
	if shop.is_bought(gs, index, t):
		var sold := UiKit.label("shop.sold_out", &"HintLabel")
		sold.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(sold)
		p.modulate = Color(1, 1, 1, 0.5)
		return p
	v.add_child(UiKit.cost_row(o["price"], gs))
	v.add_child(UiKit.button("shop.buy", func() -> void:
		var r := shop.buy_market(SaveService.game(), index, ModeScreen.now())
		if r["error"] != ShopService.Err.OK:
			UiKit.toast(self, "summon.not_enough")
			return
		SaveService.commit()
		AudioService.play_sfx("reward_claim"), true, Vector2(0, 90)))
	return p


# ---------------------------------------------------------------- packs

func _packs(shop: ShopService, gs: GameState, t: int) -> void:
	var packs := shop.visible_packs(gs, t)
	var offers := packs.filter(func(p: Dictionary) -> bool: return p["kind"] != "gems")
	var gems := packs.filter(func(p: Dictionary) -> bool: return p["kind"] == "gems")
	if not offers.is_empty():
		var v := _section("shop.offers")
		for p in offers:
			v.add_child(_pack_row(shop, gs, p, t))
	var g := _section("shop.gems")
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	g.add_child(grid)
	for p in gems:
		grid.add_child(_gem_card(shop, gs, p))
	if not PurchaseService.impl.is_available():
		var na := UiKit.label("shop.store_unavailable", &"HintLabel")
		na.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		na.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		g.add_child(na)


func _gem_card(shop: ShopService, gs: GameState, p: Dictionary) -> Control:
	var card := PanelContainer.new()
	card.theme_type_variation = &"PillPanel"
	card.custom_minimum_size = Vector2(420, 0)
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	card.add_child(v)
	var ic := UiKit.icon(Assets.texture(p["icon"]), 150)
	v.add_child(ic)
	var name_l := UiKit.label(p["name_key"], &"BodyLabel")
	name_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(name_l)
	var amount := UiKit.label("", &"CurrencyLabel", false)
	amount.text = NumberFormat.compact(int(p["grant"].get("gems", 0)))
	amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(amount)
	if shop.first_bonus_active(gs, p):
		var bonus := UiKit.label("", &"HintLabel", false)
		bonus.text = tr("shop.first_bonus") % NumberFormat.compact(int(p["first_bonus"].get("gems", 0)))
		bonus.add_theme_color_override("font_color", Palette.GOLD)
		bonus.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(bonus)
	v.add_child(_buy_button(p))
	return card


func _pack_row(shop: ShopService, gs: GameState, p: Dictionary, t: int) -> Control:
	var row := PanelContainer.new()
	row.theme_type_variation = &"PillPanel"
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 16)
	row.add_child(h)
	h.add_child(UiKit.icon(Assets.texture(p["icon"]), 150))
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(col)
	var title := UiKit.label(p["name_key"], &"HeaderLabel")
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(title)
	if p.has("desc_key"):
		var d := UiKit.label(p["desc_key"], &"HintLabel")
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		col.add_child(d)
	var strip := RewardStrip.create(Rewards.flatten(p["grant"]))
	strip.alignment = FlowContainer.ALIGNMENT_BEGIN
	col.add_child(strip)
	var expiry := shop.expires_at(gs, p)
	if expiry > 0:
		var left := UiKit.label("", &"HintLabel", false)
		left.text = tr("shop.time_left") % maxi(1, (expiry - t) / 3600)
		left.add_theme_color_override("font_color", Palette.PINK)
		col.add_child(left)
	h.add_child(_buy_button(p))
	return row


func _buy_button(p: Dictionary) -> GameButton:
	var price := PurchaseService.impl.localized_price(p["sku"])
	if price == "":
		price = tr("shop.price") % ("%d,%02d" % [int(p["price_cents"]) / 100, int(p["price_cents"]) % 100])
	var b := UiKit.button("", func() -> void: _buy(p["id"]), true, Vector2(230, 100))
	b.text = price
	b.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	b.disabled = not PurchaseService.impl.is_available()
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return b


func _buy(pack_id: String) -> void:
	if _busy:
		return
	_busy = true
	var r: Dictionary = await PurchaseService.buy_pack(pack_id)
	_busy = false
	if not is_inside_tree():
		return
	if r["error"] == ShopService.Err.OK:
		RewardPopup.open(self, "shop.thanks", r["granted"])
	elif not r.get("cancelled", false):
		UiKit.toast(self, "shop.purchase_failed")


# ---------------------------------------------------------------- vidéo

func _ad(shop: ShopService, gs: GameState, t: int) -> void:
	if not PurchaseService.impl.ads_available():
		return
	var v := _section("shop.ad")
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	v.add_child(row)
	row.add_child(UiKit.icon(Assets.texture("UI-23"), 110))
	var strip := RewardStrip.create(Rewards.flatten(GameData.loader.shop["ads"]["rewards"]))
	strip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(strip)
	var left := shop.ads_left(gs, t)
	var b := UiKit.button("", func() -> void: _watch(), true, Vector2(260, 100))
	b.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	b.text = tr("shop.ad_watch") % [left, int(GameData.loader.shop["ads"]["daily_limit"])]
	b.disabled = left <= 0
	row.add_child(b)
	var note := UiKit.label("shop.ad_note", &"HintLabel")
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(note)


func _watch() -> void:
	if _busy:
		return
	_busy = true
	var r: Dictionary = await PurchaseService.watch_ad()
	_busy = false
	if is_inside_tree() and r["error"] == ShopService.Err.OK:
		RewardPopup.open(self, "shop.ad_thanks", r["granted"])
