class_name RunInventory
extends RefCounted
## Inventaire de la run : armes (slots limités, fusion des doublons), items, or.
## Les items appliquent leurs modificateurs au système de stats, une source par exemplaire.

signal changed()
signal gold_changed(amount: int)
signal fused(fusion: FusionData)

var weapons: Array[WeaponSlot] = []
var items: Array[ItemData] = []
var gold: int = 0
## Or total ramassé (dépenses non déduites) : base des récompenses de fin de run.
var gold_collected: int = 0
var max_weapon_slots: int = 6
## Recettes de fusion vérifiées après chaque ajout d'arme.
var fusions: Array[FusionData] = []

var _stats: Stats


func _init(stats: Stats, slots: int = 6) -> void:
	_stats = stats
	max_weapon_slots = slots


## `collected` : compte dans l'or ramassé (récompense de fin de run) ; faux pour l'or de départ.
func add_gold(amount: int, collected: bool = true) -> void:
	if amount == 0:
		return
	gold += amount
	if amount > 0 and collected:
		gold_collected += amount
	gold_changed.emit(gold)


func spend(amount: int) -> bool:
	if amount > gold:
		return false
	gold -= amount
	gold_changed.emit(gold)
	return true


func can_add_weapon(weapon: WeaponData) -> bool:
	return merge_target(weapon) != null or weapons.size() < max_weapon_slots


## Exemplaire qui recevrait un doublon (le plus bas niveau non maximal), ou null.
func merge_target(weapon: WeaponData) -> WeaponSlot:
	var best: WeaponSlot = null
	for slot: WeaponSlot in weapons:
		if slot.data.id == weapon.id and not slot.is_max_level():
			if best == null or slot.level < best.level:
				best = slot
	return best


func add_weapon(weapon: WeaponData) -> bool:
	var target: WeaponSlot = merge_target(weapon)
	if target != null:
		target.level += 1
	elif weapons.size() < max_weapon_slots:
		weapons.append(WeaponSlot.new(weapon))
	else:
		return false
	_check_fusions()
	changed.emit()
	return true


## Fusionne les paires d'armes au niveau max qui correspondent à une recette.
func _check_fusions() -> void:
	for fusion: FusionData in fusions:
		var a: WeaponSlot = _max_slot(fusion.weapon_a)
		var b: WeaponSlot = _max_slot(fusion.weapon_b)
		if a == null or b == null or a == b:
			continue
		weapons.erase(b)
		weapons[weapons.find(a)] = WeaponSlot.new(fusion.result, WeaponData.MAX_LEVEL)
		fused.emit(fusion)


func _max_slot(weapon: WeaponData) -> WeaponSlot:
	for slot: WeaponSlot in weapons:
		if slot.data == weapon and slot.is_max_level():
			return slot
	return null


func add_item(item: ItemData) -> void:
	items.append(item)
	_stats.add_modifiers(StringName("item_%d" % items.size()), item.modifiers)
	changed.emit()


func count_item(item: ItemData) -> int:
	var count: int = 0
	for owned: ItemData in items:
		if owned.id == item.id:
			count += 1
	return count
