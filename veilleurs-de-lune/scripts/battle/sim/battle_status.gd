class_name BattleStatus
extends RefCounted
## Instance d'un statut posé sur une unité pendant un combat.

var def: StatusDef
var source_uid: int
var source_atk: int      # ATK du lanceur figée à l'application (DoT « caster_atk »)
var stacks: int = 1
var remaining_ms: int
var tick_acc_ms: int = 0
var potency: int = 1000  # ‰ appliqué aux ticks


func _init(d: StatusDef, src: int, src_atk: int, duration: int, n: int, pot: int) -> void:
	def = d
	source_uid = src
	source_atk = src_atk
	remaining_ms = duration
	stacks = n
	potency = pot


func is_negative() -> bool:
	return def.category != "buff"
