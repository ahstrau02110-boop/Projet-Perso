class_name RunRewards
extends RefCounted
## Bilan de fin de run. Mort en infini : les bonus des paliers terminés sont gardés,
## pas celui du palier en cours.

var victory: bool = false
var waves_cleared: int = 0
var tiers_completed: int = 0
var gold_collected: int = 0
var gems_collected: int = 0
var bonus_gold: int = 0
var bonus_gems: int = 0


func total_gold() -> int:
	return gold_collected + bonus_gold


func total_gems() -> int:
	return gems_collected + bonus_gems
