class_name SkillDef
extends RefCounted
## Définition d'une compétence. Les effets restent des Dictionary validés
## par effect.schema.json (interprétés par le moteur de combat en P1).

var id: String
var name_key: String
var desc_key: String
var kind: String  # basic | active | passive | ultimate
var icon: String
var cooldown_ms: int
var initial_cooldown_ms: int
var energy_cost: int
var targeting: Dictionary
var trigger: Dictionary
var effects: Array[Dictionary] = []
var timing: Dictionary
var presentation: Dictionary


static func from_dict(d: Dictionary) -> SkillDef:
	var s := SkillDef.new()
	s.id = d["id"]
	s.name_key = d["name_key"]
	s.desc_key = d["desc_key"]
	s.kind = d["kind"]
	s.icon = d.get("icon", "")
	s.cooldown_ms = d.get("cooldown_ms", 0)
	s.initial_cooldown_ms = d.get("initial_cooldown_ms", 0)
	s.energy_cost = d.get("energy_cost", 100 if s.kind == "ultimate" else 0)
	s.targeting = d["targeting"]
	s.trigger = d.get("trigger", {})
	for e in d["effects"]:
		s.effects.append(e)
	s.timing = d.get("timing", {})
	s.presentation = d.get("presentation", {})
	return s
