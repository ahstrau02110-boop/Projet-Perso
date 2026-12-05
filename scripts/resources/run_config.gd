class_name RunConfig
extends Resource
## Paramètres d'une run : liste des vagues d'un palier, boss de fin de palier, mode infini, boutique.

## Vagues d'un palier (20 en jeu). Le mode infini les rejoue avec des multiplicateurs.
@export var waves: Array[WaveData] = []
## Boss de la dernière vague de chaque palier (palier 0 = Gorgone…), en boucle.
@export var tier_bosses: Array[EnemyData] = []

@export_group("Mode infini")
@export var endless_hp_multiplier: float = 2.0
@export var endless_damage_multiplier: float = 1.5
@export var endless_rate_multiplier: float = 1.2

@export_group("Récompenses")
## Bonus de victoire d'un palier = valeur × (numéro du palier).
@export var victory_gold_bonus: int = 150
@export var victory_gems_bonus: int = 10

@export_group("Boutique")
@export var weapon_slots: int = 6
@export var starting_gold: int = 0
@export var shop_offer_count: int = 4
@export_range(0.0, 1.0) var weapon_offer_chance: float = 0.45
@export var reroll_base_cost: int = 1
@export var reroll_wave_factor: float = 0.5
@export var reroll_step: int = 1
@export var price_growth_per_wave: float = 0.15
## Or gagné par point d'XP ramassé.
@export var gold_per_xp: float = 0.75
## Poids de tirage des items par rareté (1 à 4).
@export var rarity_weights: PackedFloat32Array = PackedFloat32Array([10.0, 5.0, 2.0, 1.0])


func waves_per_tier() -> int:
	return maxi(1, waves.size())


func make_plan(number: int) -> WavePlan:
	var plan: WavePlan = WavePlan.new()
	var per_tier: int = waves_per_tier()
	plan.number = number
	@warning_ignore("integer_division")
	plan.tier = (number - 1) / per_tier
	plan.index_in_tier = (number - 1) % per_tier + 1
	plan.is_final = plan.index_in_tier == per_tier
	plan.data = waves[plan.index_in_tier - 1]
	plan.duration = plan.data.duration
	var tier_hp: float = pow(endless_hp_multiplier, plan.tier)
	plan.hp_multiplier = plan.data.hp_multiplier * tier_hp
	plan.damage_multiplier = plan.data.damage_multiplier * pow(endless_damage_multiplier, plan.tier)
	plan.rate_multiplier = pow(endless_rate_multiplier, plan.tier)
	plan.boss = plan.data.boss
	if plan.is_final and not tier_bosses.is_empty():
		plan.boss = tier_bosses[plan.tier % tier_bosses.size()]
	plan.boss_hp_multiplier = tier_hp
	return plan
