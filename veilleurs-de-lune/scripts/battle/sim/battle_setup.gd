class_name BattleSetup
extends RefCounted
## Entrée complète et sérialisable d'un combat. Même setup = même BattleLog.
## team_a / team_b : UnitSpec (Dictionary) produits par TeamBuilder.
## inputs : ultimes manuels enregistrés [{tick, uid}] (rejouables à l'identique).

var seed: int = 1
var team_a: Array[Dictionary] = []
var team_b: Array[Dictionary] = []
var ult_mode_a: String = "auto"  # auto | manual (l'équipe B est toujours auto)
var max_ms: int = 90000
var inputs: Array[Dictionary] = []
var record_events := true          # false : calcul instantané (AFK, simulation de masse)
var stage_id: String = ""
var mode: String = "campaign"      # campaign | tower | dungeon
var context_id: String = ""        # étage de tour, "donjon:palier"…


func to_dict() -> Dictionary:
	return {"seed": seed, "team_a": team_a, "team_b": team_b, "ult_mode_a": ult_mode_a,
		"max_ms": max_ms, "inputs": inputs, "stage_id": stage_id,
		"mode": mode, "context_id": context_id}


static func from_dict(d: Dictionary) -> BattleSetup:
	var s := BattleSetup.new()
	s.seed = int(d["seed"])
	for u in d["team_a"]:
		s.team_a.append(u)
	for u in d["team_b"]:
		s.team_b.append(u)
	s.ult_mode_a = d.get("ult_mode_a", "auto")
	s.max_ms = int(d.get("max_ms", 90000))
	for i in d.get("inputs", []):
		s.inputs.append(i)
	s.stage_id = d.get("stage_id", "")
	s.mode = d.get("mode", "campaign")
	s.context_id = d.get("context_id", "")
	return s


func duplicate_setup() -> BattleSetup:
	return BattleSetup.from_dict(JsonUtil.normalize_ints(JSON.parse_string(JSON.stringify(to_dict()))))
