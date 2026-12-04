class_name SynergyState
extends RefCounted
## Synergies de la run : sets d'éléments actifs (bonus de stats, statuts améliorés, recalculés à
## chaque changement d'inventaire) et réactions entre éléments déclenchées par les coups.

const SETS_DIR: String = "res://data/synergies/sets"
const REACTIONS_DIR: String = "res://data/synergies/reactions"
const FUSIONS_DIR: String = "res://data/synergies/fusions"
## Délai minimal entre deux réactions sur un même ennemi.
const REACTION_COOLDOWN: float = 0.4
const SOURCE_PREFIX: String = "set_"

var sets: Array[ElementSetData] = []
var reactions: Array[ReactionData] = []
var fusions: Array[FusionData] = []
## id de réaction -> nombre de déclenchements pendant la run.
var reaction_counts: Dictionary = {}
## élément -> points (somme des niveaux des armes de l'élément).
var points: Dictionary = {}
## StatusData -> StatusData amélioré.
var _upgrades: Dictionary = {}
var _stats: Stats


func _init(stats: Stats, set_list: Array[ElementSetData] = [], reaction_list: Array[ReactionData] = []) -> void:
	_stats = stats
	sets = set_list
	reactions = reaction_list


static func create(stats: Stats) -> SynergyState:
	var list: Array[ElementSetData] = []
	for res: Resource in DataLoader.load_all(SETS_DIR):
		var element_set: ElementSetData = res as ElementSetData
		if element_set != null:
			list.append(element_set)
	var reaction_list: Array[ReactionData] = []
	for res: Resource in DataLoader.load_all(REACTIONS_DIR):
		var reaction: ReactionData = res as ReactionData
		if reaction != null:
			reaction_list.append(reaction)
	var result: SynergyState = SynergyState.new(stats, list, reaction_list)
	for res: Resource in DataLoader.load_all(FUSIONS_DIR):
		var fusion: FusionData = res as FusionData
		if fusion != null:
			result.fusions.append(fusion)
	return result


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


## Applique les réactions d'un coup de `weapon` sur `enemy` ; retourne les dégâts du coup (modifiés).
func react(enemy: Enemy, damage: float, weapon: WeaponData) -> float:
	if enemy.statuses.is_empty() or enemy.reaction_cooldown > 0.0:
		return damage
	for element: StringName in weapon.elements():
		for reaction: ReactionData in reactions:
			if reaction.effect == ReactionData.Effect.CHAIN_RANGE:
				continue
			var index: int = _matching_status(reaction, element, enemy.statuses)
			if index < 0:
				continue
			enemy.reaction_cooldown = REACTION_COOLDOWN
			return _trigger(reaction, enemy, damage, index)
	return damage


## Portée de rebond multipliée (réaction passive) depuis `enemy` pour une chaîne de `weapon`.
func chain_range_multiplier(enemy: Enemy, weapon: WeaponData) -> float:
	if enemy.statuses.is_empty():
		return 1.0
	for element: StringName in weapon.elements():
		for reaction: ReactionData in reactions:
			if reaction.effect == ReactionData.Effect.CHAIN_RANGE and _matching_status(reaction, element, enemy.statuses) >= 0:
				_record(reaction, enemy.global_position)
				return reaction.value
	return 1.0


func _matching_status(reaction: ReactionData, element: StringName, statuses: StatusSet) -> int:
	for i: int in statuses.size():
		var status: StatusData = statuses.status_at(i)
		if status.element != element and reaction.matches(element, status.element):
			return i
	return -1


func _trigger(reaction: ReactionData, enemy: Enemy, damage: float, index: int) -> float:
	var status: StatusData = enemy.statuses.status_at(index)
	var stacks: int = enemy.statuses.stacks_of(status.id)
	var power: float = enemy.statuses.power_at(index)
	var at: Vector2 = enemy.global_position
	_record(reaction, at)
	if reaction.consume:
		enemy.statuses.remove(status.id)
	match reaction.effect:
		ReactionData.Effect.EXPLOSION:
			_explode(reaction, at, damage * reaction.damage_multiplier + reaction.value * stacks)
		ReactionData.Effect.BONUS_DAMAGE:
			FxLayer.burst(at, enemy.radius * 1.6, reaction.color, 0.25)
			return damage * reaction.value
		ReactionData.Effect.SPREAD_STATUS:
			_spread(reaction, enemy, status, power / maxf(1.0, stacks))
		ReactionData.Effect.AMPLIFY:
			if enemy.statuses.amplify(reaction.value):
				FxLayer.burst(at, enemy.radius * 1.8, reaction.color, 0.3)
	return damage


func _explode(reaction: ReactionData, at: Vector2, damage: float) -> void:
	var enemies: Array[Node2D] = Weapon.active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var other: Enemy = enemies[i] as Enemy
		if not other.is_targetable():
			continue
		var offset: Vector2 = other.global_position - at
		var reach: float = reaction.radius + other.radius
		if offset.length_squared() <= reach * reach:
			other.take_damage(damage, offset.normalized() * 150.0)
			if reaction.apply_status != null and other.is_alive():
				other.apply_status(reaction.apply_status, reaction.apply_power)
	FxLayer.burst(at, reaction.radius, reaction.color, 0.4)


func _spread(reaction: ReactionData, source: Enemy, status: StatusData, power: float) -> void:
	var targets: int = 0
	for node: Node2D in Weapon.active_enemies():
		var other: Enemy = node as Enemy
		if other == source or not other.is_targetable():
			continue
		if other.global_position.distance_squared_to(source.global_position) <= reaction.radius * reaction.radius:
			other.apply_status(status, power)
			FxLayer.burst(other.global_position, other.radius * 1.4, reaction.color, 0.25)
			targets += 1
			if targets >= reaction.max_targets:
				return


func _record(reaction: ReactionData, at: Vector2) -> void:
	reaction_counts[reaction.id] = reaction_count(reaction.id) + 1
	if SaveManager.discover(reaction.id):
		GameState.gems_collected += reaction.gem_reward
		Events.reaction_discovered.emit(reaction, at)


## Fusion effectuée : grimoire et gemmes à la première découverte, annonce.
func on_fused(fusion: FusionData) -> void:
	var first: bool = SaveManager.discover(fusion.id)
	if first:
		GameState.gems_collected += fusion.gem_reward
	Events.weapon_fused.emit(fusion, first)


func reaction_count(reaction_id: StringName) -> int:
	var value: int = reaction_counts.get(reaction_id, 0)
	return value
