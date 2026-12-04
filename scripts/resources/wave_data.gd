class_name WaveData
extends Resource
## Une vague : durée, ennemis tirables, débit (interpolé du début à la fin) et multiplicateurs.

@export var duration: float = 20.0
@export var spawns: Array[WaveSpawnEntry] = []
## Groupes d'ennemis par seconde, interpolés linéairement sur la durée de la vague.
@export var rate_start: float = 1.0
@export var rate_end: float = 2.0
@export var max_alive: int = 400
@export var hp_multiplier: float = 1.0
@export var damage_multiplier: float = 1.0
## Boss de la vague : s'il existe, la vague se termine à sa mort et non au chrono.
@export var boss: EnemyData
@export var boss_delay: float = 1.5
## Chance qu'un ennemi apparaisse en élite (PV ×4, dégâts ×1,5, gemme et XP bonus).
@export_range(0.0, 1.0) var elite_chance: float = 0.0
