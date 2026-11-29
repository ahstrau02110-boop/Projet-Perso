class_name StatsDef
extends RefCounted
## Bloc de statistiques (entiers ; taux en ‰).

var hp: int
var atk: int
var def: int
var spd: int
var crit_rate: int = 50
var crit_dmg: int = 1500
var accuracy: int = 1000
var evasion: int = 0
var energy_on_attack: int = 10
var energy_on_hit: int = 5


static func from_dict(d: Dictionary) -> StatsDef:
	var s := StatsDef.new()
	s.hp = d["hp"]
	s.atk = d["atk"]
	s.def = d["def"]
	s.spd = d["spd"]
	s.crit_rate = d.get("crit_rate", s.crit_rate)
	s.crit_dmg = d.get("crit_dmg", s.crit_dmg)
	s.accuracy = d.get("accuracy", s.accuracy)
	s.evasion = d.get("evasion", s.evasion)
	s.energy_on_attack = d.get("energy_on_attack", s.energy_on_attack)
	s.energy_on_hit = d.get("energy_on_hit", s.energy_on_hit)
	return s


func to_dict() -> Dictionary:
	return {
		"hp": hp, "atk": atk, "def": def, "spd": spd,
		"crit_rate": crit_rate, "crit_dmg": crit_dmg, "accuracy": accuracy,
		"evasion": evasion, "energy_on_attack": energy_on_attack, "energy_on_hit": energy_on_hit,
	}
