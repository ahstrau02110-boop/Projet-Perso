class_name ShopPanel
extends Control
## Boutique entre les vagues : offres (achat, verrou), relance, armes possédées, items, stats.

const STAT_ORDER: Array[StringName] = [
	Stat.MAX_HP, Stat.HP_REGEN, Stat.ARMOR, Stat.MOVE_SPEED, Stat.DAMAGE, Stat.ATTACK_SPEED,
	Stat.RANGE, Stat.CRIT_CHANCE, Stat.CRIT_DAMAGE, Stat.PICKUP_RANGE, Stat.XP_GAIN,
]

var _title: Label
var _gold: Label
var _cards: Array[Dictionary] = []
var _reroll: Button
var _next: Button
var _weapons_title: Label
var _weapon_slots: HBoxContainer
var _items_label: Label
var _stats_label: Label
var _sets_label: Label
var _notice: Label


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	visible = false
	_build()
	Events.shop_opened.connect(_on_shop_opened)
	Events.shop_closed.connect(func() -> void:
		visible = false
		_notice.text = "")
	Events.weapon_fused.connect(func(resource: Resource, first: bool) -> void:
		var fusion: FusionData = resource as FusionData
		_notice.text = "Fusion secrète : %s + %s = %s !%s" % [fusion.weapon_a.display_name, fusion.weapon_b.display_name,
			fusion.result.display_name, "  Nouvelle entrée au grimoire (+%d gemmes)" % fusion.gem_reward if first else ""])
	Events.run_ended.connect(func(_rewards: RunRewards) -> void: visible = false)


func buy(index: int) -> void:
	if GameState.shop.buy(index, GameState.inventory):
		refresh()


func toggle_lock(index: int) -> void:
	GameState.shop.toggle_lock(index)
	refresh()


func reroll() -> void:
	if GameState.shop.reroll(GameState.inventory):
		refresh()


func next_wave() -> void:
	Events.next_wave_requested.emit()


func _on_shop_opened() -> void:
	visible = true
	refresh()
	_next.grab_focus()


func refresh() -> void:
	var shop: Shop = GameState.shop
	var inventory: RunInventory = GameState.inventory
	_title.text = "Boutique  ·  avant la vague %d" % shop.wave
	_gold.text = "Or : %d" % inventory.gold
	for i: int in _cards.size():
		_refresh_card(i, shop, inventory)
	var cost: int = shop.reroll_cost()
	_reroll.text = "Relancer  (%d or)" % cost
	_reroll.disabled = inventory.gold < cost
	_refresh_inventory(inventory)


func _refresh_card(index: int, shop: Shop, inventory: RunInventory) -> void:
	var card: Dictionary = _cards[index]
	var panel: PanelContainer = card["panel"]
	var name_label: Label = card["name"]
	var kind_label: Label = card["kind"]
	var desc_label: Label = card["desc"]
	var buy_button: Button = card["buy"]
	var lock_button: Button = card["lock"]
	var offer: Resource = shop.offers[index] if index < shop.offers.size() else null
	panel.modulate.a = 1.0 if offer != null else 0.35
	lock_button.disabled = offer == null
	lock_button.text = "Verrouillé" if shop.locked[index] else "Verrouiller"
	if offer == null:
		name_label.text = "Vendu"
		kind_label.text = ""
		desc_label.text = ""
		buy_button.text = "—"
		buy_button.disabled = true
		return
	var color: Color = Color.WHITE
	if offer is WeaponData:
		var weapon: WeaponData = offer as WeaponData
		color = weapon.color
		name_label.text = weapon.display_name
		var target: WeaponSlot = inventory.merge_target(weapon)
		var level: int = target.level + 1 if target != null else 1
		var tag_names: PackedStringArray = []
		for tag: String in weapon.tags:
			tag_names.append(Element.label(StringName(tag)))
		kind_label.text = "Arme · %s" % ", ".join(tag_names)
		desc_label.text = ("Améliore en niv. %d\n" % level if target != null else "") + weapon.describe(level)
	else:
		var item: ItemData = offer as ItemData
		color = item.color
		name_label.text = item.display_name
		var owned: int = inventory.count_item(item)
		kind_label.text = "Objet · %s" % ["commun", "rare", "épique", "légendaire"][clampi(item.rarity, 1, 4) - 1]
		desc_label.text = item.describe() + ("\n(possédé ×%d)" % owned if owned > 0 else "")
	name_label.add_theme_color_override(&"font_color", color.lightened(0.3))
	var style: StyleBoxFlat = panel.get_theme_stylebox(&"panel") as StyleBoxFlat
	style.border_color = UiStyle.GOLD if shop.locked[index] else color
	var price: int = shop.price(offer)
	buy_button.disabled = not shop.can_buy(index, inventory)
	if offer is WeaponData and not inventory.can_add_weapon(offer as WeaponData):
		buy_button.text = "Slots pleins"
	else:
		buy_button.text = "Acheter  %d or" % price


func _refresh_inventory(inventory: RunInventory) -> void:
	_weapons_title.text = "Armes  %d / %d" % [inventory.weapons.size(), inventory.max_weapon_slots]
	var slots: Array[Node] = _weapon_slots.get_children()
	for i: int in slots.size():
		var label: Label = slots[i] as Label
		if i < inventory.weapons.size():
			var slot: WeaponSlot = inventory.weapons[i]
			label.text = "%s\nniv. %d" % [slot.data.display_name, slot.level]
			label.add_theme_color_override(&"font_color", slot.data.color.lightened(0.35))
		else:
			label.text = "—"
			label.add_theme_color_override(&"font_color", Color(1, 1, 1, 0.4))
	var parts: PackedStringArray = []
	var seen: Dictionary = {}
	for item: ItemData in inventory.items:
		if not seen.has(item.id):
			seen[item.id] = true
			parts.append("%s ×%d" % [item.display_name, inventory.count_item(item)])
	_items_label.text = "Objets : " + (", ".join(parts) if not parts.is_empty() else "aucun")
	var stat_lines: PackedStringArray = []
	for stat: StringName in STAT_ORDER:
		var value: float = GameState.stats.get_value(stat)
		var shown: String = "%d %%" % roundi(value * 100.0) if stat in Stat.PERCENT else str(snappedf(value, 0.1))
		var stat_name: String = Stat.label(stat)
		stat_lines.append("%s%s : %s" % [stat_name.left(1).to_upper(), stat_name.substr(1), shown])
	_stats_label.text = "\n".join(stat_lines)
	_sets_label.text = sets_text()


## Points par élément possédé et effet de chaque palier (atteint ou non).
static func sets_text() -> String:
	var lines: PackedStringArray = []
	var synergies: SynergyState = GameState.synergies
	for element_set: ElementSetData in synergies.sets:
		var points: int = synergies.points_of(element_set.element)
		if points <= 0:
			continue
		var tiers: PackedStringArray = []
		for tier: SetTierData in element_set.tiers:
			var mark: String = "[%d] " % tier.threshold
			tiers.append(mark + tier.describe() + ("" if points >= tier.threshold else " (inactif)"))
		lines.append("%s : %d pt%s\n  %s" % [element_set.display_name, points, "s" if points > 1 else "", "\n  ".join(tiers)])
	return "\n".join(lines) if not lines.is_empty() else "Aucun set : 2 points d'un élément (niveaux cumulés) activent un bonus."


func _build() -> void:
	add_child(UiStyle.dim(0.92))
	var margin: MarginContainer = MarginContainer.new()
	margin.set_anchors_preset(Control.PRESET_FULL_RECT)
	for side: String in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 48)
	add_child(margin)
	var root: HBoxContainer = HBoxContainer.new()
	root.add_theme_constant_override(&"separation", 40)
	margin.add_child(root)

	var main: VBoxContainer = VBoxContainer.new()
	main.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	main.add_theme_constant_override(&"separation", 28)
	root.add_child(main)

	var header: HBoxContainer = HBoxContainer.new()
	main.add_child(header)
	_title = UiStyle.label(52)
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(_title)
	_gold = UiStyle.label(48)
	_gold.add_theme_color_override(&"font_color", UiStyle.GOLD)
	header.add_child(_gold)
	_notice = UiStyle.label(28)
	_notice.add_theme_color_override(&"font_color", UiStyle.GOLD)
	main.add_child(_notice)

	var offers: HBoxContainer = HBoxContainer.new()
	offers.add_theme_constant_override(&"separation", 24)
	main.add_child(offers)
	for i: int in GameState.config.shop_offer_count:
		offers.add_child(_build_card(i))

	var actions: HBoxContainer = HBoxContainer.new()
	actions.add_theme_constant_override(&"separation", 24)
	main.add_child(actions)
	_reroll = UiStyle.button("Relancer", 32, Vector2(340, 80))
	_reroll.pressed.connect(reroll)
	actions.add_child(_reroll)
	var spacer: Control = Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	actions.add_child(spacer)
	_next = UiStyle.button("Vague suivante  »", 36, Vector2(420, 80))
	_next.pressed.connect(next_wave)
	actions.add_child(_next)

	_weapons_title = UiStyle.label(32)
	main.add_child(_weapons_title)
	_weapon_slots = HBoxContainer.new()
	_weapon_slots.add_theme_constant_override(&"separation", 14)
	main.add_child(_weapon_slots)
	for i: int in GameState.config.weapon_slots:
		var slot: Label = UiStyle.label(22, "—", false)
		slot.custom_minimum_size = Vector2(196, 86)
		slot.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		slot.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		slot.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		slot.add_theme_stylebox_override(&"normal", UiStyle.box(UiStyle.PANEL, 12, 2, Color(1, 1, 1, 0.3)))
		_weapon_slots.add_child(slot)
	_items_label = UiStyle.label(24, "", false)
	_items_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_items_label.custom_minimum_size = Vector2(1300, 0)
	main.add_child(_items_label)

	var stats_panel: PanelContainer = PanelContainer.new()
	stats_panel.custom_minimum_size = Vector2(380, 0)
	stats_panel.add_theme_stylebox_override(&"panel", UiStyle.box(UiStyle.PANEL, 18, 3, Color(1, 1, 1, 0.3)))
	root.add_child(stats_panel)
	var stats_column: VBoxContainer = VBoxContainer.new()
	stats_column.add_theme_constant_override(&"separation", 16)
	stats_panel.add_child(stats_column)
	stats_column.add_child(UiStyle.label(34, "Statistiques"))
	_stats_label = UiStyle.label(25, "", false)
	stats_column.add_child(_stats_label)
	stats_column.add_child(UiStyle.label(30, "Sets d'éléments"))
	_sets_label = UiStyle.label(19, "", false)
	_sets_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_sets_label.custom_minimum_size = Vector2(380, 0)
	stats_column.add_child(_sets_label)


func _build_card(index: int) -> PanelContainer:
	var panel: PanelContainer = PanelContainer.new()
	panel.custom_minimum_size = Vector2(330, 400)
	panel.add_theme_stylebox_override(&"panel", UiStyle.box(UiStyle.PANEL, 18, 5, Color.WHITE))
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 10)
	panel.add_child(column)
	var name_label: Label = UiStyle.label(32)
	name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	column.add_child(name_label)
	var kind_label: Label = UiStyle.label(22, "", false)
	kind_label.add_theme_color_override(&"font_color", Color(1, 1, 1, 0.65))
	column.add_child(kind_label)
	var desc_label: Label = UiStyle.label(25, "", false)
	desc_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc_label.size_flags_vertical = Control.SIZE_EXPAND_FILL
	column.add_child(desc_label)
	var buy_button: Button = UiStyle.button("", 26, Vector2(0, 64))
	buy_button.pressed.connect(buy.bind(index))
	column.add_child(buy_button)
	var lock_button: Button = UiStyle.button("", 22, Vector2(0, 48))
	lock_button.pressed.connect(toggle_lock.bind(index))
	column.add_child(lock_button)
	_cards.append({"panel": panel, "name": name_label, "kind": kind_label, "desc": desc_label, "buy": buy_button, "lock": lock_button})
	return panel
