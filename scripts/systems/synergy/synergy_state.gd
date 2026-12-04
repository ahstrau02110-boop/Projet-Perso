class_name SynergyState
extends RefCounted
## Synergies de la run : sets d'éléments actifs (bonus de stats, statuts améliorés).
## Recalculé à chaque changement d'inventaire. Les réactions et fusions s'y ajoutent.

const SETS_DIR: String = "res://data/synergies/sets"
const SOURCE_PREFIX: String = "set_"

var sets: Array[ElementSetData] = []
## élément -> points (somme des niveaux des armes de l'élément).
var points: Dictionary = {}
## StatusData -> StatusData amélioré.
var _upgrades: Dictionary = {}
var _stats: Stats


func _init(stats: Stats, set_list: Array[ElementSetData] = []) -> void:
	_stats = stats
	sets = set_list


static func create(stats: Stats) -> SynergyState:
	var list: Array[ElementSetData] = []
	for res: Resource in DataLoader.load_all(SETS_DIR):
		var element_set: ElementSetData = res as ElementSetData
		if element_set != null:
			list.append(element_set)
	return SynergyState.new(stats, list)


func refresh(weapons: Array[WeaponSlot]) -> void:
	points.clear()
	for slot: WeaponSlot in weapons:
		for element: StringName in slot.data.elements():
			points[element] = points_of(element) + slot.level
	_upgrades.clear()
	for element_set: ElementSetData in sets:
		var source: StringName = StringName(SOURCE_PREFIX + element_set.element)
		_stats.remove_source(source)
		for tier: SetTierData in element_set.active_tiers(points_of(element_set.element)):
			_stats.add_modifiers(source, tier.modifiers)
			for i: int in mini(tier.status_from.size(), tier.status_to.size()):
				_upgrades[tier.status_from[i]] = tier.status_to[i]


func points_of(element: StringName) -> int:
	var value: int = points.get(element, 0)
	return value


## Nombre de paliers actifs du set de cet élément.
func tier_count(element: StringName) -> int:
	for element_set: ElementSetData in sets:
		if element_set.element == element:
			return element_set.active_tiers(points_of(element)).size()
	return 0


## Statut effectivement appliqué (version améliorée si un set l'a remplacé).
func upgrade(status: StatusData) -> StatusData:
	var upgraded: StatusData = _upgrades.get(status, status)
	return upgraded
