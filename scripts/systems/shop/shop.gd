class_name Shop
extends RefCounted
## Boutique entre les vagues : offres (armes ou items), relance payante et croissante, verrouillage.
## Une offre verrouillée survit aux relances et à la boutique suivante.

const WEAPONS_DIR: String = "res://data/weapons"
const ITEMS_DIR: String = "res://data/items/shop"

## WeaponData, ItemData, ou null si l'offre a été achetée.
var offers: Array[Resource] = []
var locked: Array[bool] = []
var reroll_count: int = 0
var wave: int = 1

var _config: RunConfig
var _weapons: Array[WeaponData] = []
var _items: Array[ItemData] = []
var _rng: RandomNumberGenerator = RandomNumberGenerator.new()


func _init(config: RunConfig, weapon_pool: Array[WeaponData], item_pool: Array[ItemData], seed_value: int = 0) -> void:
	_config = config
	_weapons = weapon_pool
	_items = item_pool
	if seed_value != 0:
		_rng.seed = seed_value
	else:
		_rng.randomize()


static func create(config: RunConfig) -> Shop:
	var weapon_pool: Array[WeaponData] = []
	for res: Resource in DataLoader.load_all(WEAPONS_DIR):
		var weapon: WeaponData = res as WeaponData
		if weapon != null and weapon.in_shop:
			weapon_pool.append(weapon)
	var item_pool: Array[ItemData] = []
	for res: Resource in DataLoader.load_all(ITEMS_DIR):
		var item: ItemData = res as ItemData
		if item != null and item.in_shop:
			item_pool.append(item)
	return Shop.new(config, weapon_pool, item_pool)


## Prépare la boutique affichée avant la vague `for_wave`.
func prepare(for_wave: int) -> void:
	wave = for_wave
	reroll_count = 0
	_fill()


func reroll_cost() -> int:
	return _config.reroll_base_cost + floori(wave * _config.reroll_wave_factor) + reroll_count * _config.reroll_step


func reroll(inventory: RunInventory) -> bool:
	if not inventory.spend(reroll_cost()):
		return false
	reroll_count += 1
	_fill()
	return true


func price(offer: Resource) -> int:
	var base: int = 0
	if offer is WeaponData:
		base = (offer as WeaponData).base_price
	elif offer is ItemData:
		base = (offer as ItemData).base_price
	return maxi(1, roundi(base * (1.0 + _config.price_growth_per_wave * (wave - 1))))


func can_buy(index: int, inventory: RunInventory) -> bool:
	var offer: Resource = offers[index]
	if offer == null or inventory.gold < price(offer):
		return false
	if offer is WeaponData:
		return inventory.can_add_weapon(offer as WeaponData)
	return true


func buy(index: int, inventory: RunInventory) -> bool:
	if not can_buy(index, inventory):
		return false
	var offer: Resource = offers[index]
	inventory.spend(price(offer))
	if offer is WeaponData:
		inventory.add_weapon(offer as WeaponData)
	else:
		inventory.add_item(offer as ItemData)
	offers[index] = null
	locked[index] = false
	return true


func toggle_lock(index: int) -> void:
	if offers[index] != null:
		locked[index] = not locked[index]


func _fill() -> void:
	var count: int = _config.shop_offer_count
	offers.resize(count)
	locked.resize(count)
	for i: int in count:
		if locked[i] and offers[i] != null:
			continue
		locked[i] = false
		offers[i] = _roll_offer()


func _roll_offer() -> Resource:
	var want_weapon: bool = _rng.randf() < _config.weapon_offer_chance
	if not _weapons.is_empty() and (want_weapon or _items.is_empty()):
		return _weapons[_rng.randi_range(0, _weapons.size() - 1)]
	if _items.is_empty():
		return null
	var total: float = 0.0
	for item: ItemData in _items:
		total += _rarity_weight(item.rarity)
	var roll: float = _rng.randf() * total
	for item: ItemData in _items:
		roll -= _rarity_weight(item.rarity)
		if roll <= 0.0:
			return item
	return _items.back()


func _rarity_weight(rarity: int) -> float:
	var index: int = clampi(rarity, 1, 4) - 1
	return _config.rarity_weights[index] if index < _config.rarity_weights.size() else 1.0
