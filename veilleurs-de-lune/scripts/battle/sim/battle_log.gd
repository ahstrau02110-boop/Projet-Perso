class_name BattleLog
extends RefCounted
## Journal horodaté d'un combat : seule source de vérité pour la vue (qui le rejoue).
## Événement : {t, type, src, dst, data}

const SPAWN := "spawn"
const ACTION_START := "action_start"   # data: {skill, kind, impact_ms, lock_ms}
const CAST_CANCEL := "cast_cancel"
const SKILL_RESOLVE := "skill_resolve" # data: {skill, targets}
const HIT := "hit"                     # data: {amount, crit, shield_absorbed, hp, source: skill|status, faction: +1/0/-1}
const MISS := "miss"
const HEAL := "heal"                   # data: {amount, hp}
const SHIELD_GAIN := "shield_gain"     # data: {amount, total}
const SHIELD_BREAK := "shield_break"
const STATUS_APPLY := "status_apply"   # data: {status, stacks, duration_ms}
const STATUS_TICK := "status_tick"
const STATUS_EXPIRE := "status_expire" # data: {status}
const STATUS_REMOVE := "status_remove" # data: {status, by: cleanse|dispel}
const ENERGY := "energy"               # data: {value}
const ULT_READY := "ult_ready"
const EXECUTE := "execute"
const DEATH := "death"
const SUMMON := "summon"
const PHASE_CHANGE := "phase_change"   # data: {phase, asset_state}
const BATTLE_END := "battle_end"       # data: {winner, reason}

var version := 1
var setup: Dictionary = {}
var events: Array[Dictionary] = []
var result: Dictionary = {}


func add(t: int, type: String, src: int, dst: int, data: Dictionary = {}) -> void:
	events.append({"t": t, "type": type, "src": src, "dst": dst, "data": data})


func to_dict() -> Dictionary:
	return {"version": version, "setup": setup, "events": events, "result": result}


## Empreinte stable (comparaison de déterminisme, replays, futur contrôle serveur).
func digest() -> String:
	return JSON.stringify({"events": events, "result": result}).sha256_text()
