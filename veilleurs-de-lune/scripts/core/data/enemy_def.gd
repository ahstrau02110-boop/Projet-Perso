class_name EnemyDef
extends RefCounted
## Définition d'un ennemi ou d'un boss.

var id: String
var name_key: String
var faction: String
var role: String
var row_pref: String
var base_stats: StatsDef
var growth: Dictionary
var skills: Dictionary
var ai: Dictionary
var asset: String
var rig: String
var parts: String
var parts_enraged: String
var is_boss: bool
var scale: float
var phases: Array[Dictionary] = []


static func from_dict(d: Dictionary) -> EnemyDef:
	var e := EnemyDef.new()
	e.id = d["id"]
	e.name_key = d["name_key"]
	e.faction = d["faction"]
	e.role = d["role"]
	e.row_pref = d["row_pref"]
	e.base_stats = StatsDef.from_dict(d["base_stats"])
	e.growth = d["growth"]
	e.skills = d["skills"]
	e.ai = d.get("ai", {"ult_policy": "asap"})
	e.asset = d["asset"]
	e.rig = d["rig"]
	e.parts = d["parts"]
	e.parts_enraged = d.get("parts_enraged", "")
	e.is_boss = d.get("is_boss", false)
	e.scale = float(d.get("scale", 1.0))
	for p in d.get("phases", []):
		e.phases.append(p)
	return e
