class_name StatusDef
extends RefCounted
## Définition d'un statut.

var id: String
var name_key: String
var icon: String
var category: String  # buff | debuff | control
var dispellable: bool
var stacking: String  # refresh | stack | independent | ignore
var max_stacks: int
var modifiers: Array[Dictionary] = []
var tick: Dictionary
var flags: PackedStringArray
var vfx: String


static func from_dict(d: Dictionary) -> StatusDef:
	var s := StatusDef.new()
	s.id = d["id"]
	s.name_key = d["name_key"]
	s.icon = d["icon"]
	s.category = d["category"]
	s.dispellable = d["dispellable"]
	s.stacking = d["stacking"]
	s.max_stacks = d.get("max_stacks", 1)
	for m in d.get("modifiers", []):
		s.modifiers.append(m)
	s.tick = d.get("tick", {})
	s.flags = PackedStringArray(d.get("flags", []))
	s.vfx = d.get("vfx", "")
	return s


func has_flag(flag: String) -> bool:
	return flag in flags
