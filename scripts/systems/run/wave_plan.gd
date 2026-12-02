class_name WavePlan
extends RefCounted
## Vague concrète à jouer : WaveData + multiplicateurs du palier (mode infini).

var number: int = 1
var tier: int = 0
var index_in_tier: int = 1
var is_final: bool = false
var data: WaveData
var duration: float = 20.0
var hp_multiplier: float = 1.0
var damage_multiplier: float = 1.0
var rate_multiplier: float = 1.0
var boss: EnemyData
## Les boss ignorent le multiplicateur de PV de la vague, seul le palier compte.
var boss_hp_multiplier: float = 1.0


func has_boss() -> bool:
	return boss != null


func spawn_rate(elapsed: float) -> float:
	var t: float = clampf(elapsed / maxf(duration, 0.01), 0.0, 1.0)
	return lerpf(data.rate_start, data.rate_end, t) * rate_multiplier
