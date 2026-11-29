class_name BattleUnit
extends RefCounted
## État d'une unité pendant le combat (logique pure, aucun nœud).
## Slots : 0-1 ligne avant, 2-4 ligne arrière. Colonnes (pour « le plus proche ») :
## les slots sont projetés sur 5 colonnes pour mesurer une distance latérale.

const SLOT_COLUMN := [1, 3, 0, 2, 4]
## Statistiques pouvant devenir négatives (bonus/malus en ‰)
const SIGNED_STATS := ["dmg_bonus", "dmg_reduction", "heal_bonus"]
const STAT_NAMES := ["hp", "atk", "def", "spd", "crit_rate", "crit_dmg", "accuracy", "evasion",
	"energy_on_attack", "energy_on_hit", "heal_bonus", "dmg_bonus", "dmg_reduction"]

var uid: int
var team: int            # 0 = attaquant (joueur), 1 = défenseur
var slot: int
var def_id: String
var kind: String         # hero | enemy
var faction: String
var role: String
var level: int
var is_boss := false
var ai: Dictionary = {}

var base: Dictionary = {}     # stat -> int (niveau appliqué)
var max_hp: int
var hp: int
var energy := 0
var atb := 0
var lock_ms := 0
var alive := true
var ult_requested := false

## kind -> SkillDef (basic, active, ultimate) ; passives à part
var skills: Dictionary = {}
var passives: Array[SkillDef] = []
var cooldowns: Dictionary = {}       # skill id -> ms restantes
var statuses: Array[BattleStatus] = []
var shields: Array[Dictionary] = []  # [{amount, remaining_ms}]
var perm_mods: Array[Dictionary] = []  # modificateurs permanents (phases de boss)
var phases: Array[Dictionary] = []
var phase_index := 0
var fired_once: Dictionary = {}      # skill id -> true
var periodic_acc: Dictionary = {}    # skill id -> ms cumulées


func row() -> String:
	return "front" if slot <= 1 else "back"


func column() -> int:
	return SLOT_COLUMN[slot]


func hp_permille() -> int:
	return int(hp * 1000 / max_hp) if max_hp > 0 else 0


func shield_total() -> int:
	var s := 0
	for sh in shields:
		s += int(sh["amount"])
	return s


func has_flag(flag: String) -> bool:
	for st in statuses:
		if flag in st.def.flags:
			return true
	return false


func find_status(id: String) -> BattleStatus:
	for st in statuses:
		if st.def.id == id:
			return st
	return null


## Statistique effective : (base + Σ add) × (1000 + Σ mul) / 1000, entiers.
func stat(name: String) -> int:
	var add := 0
	var mul := 0
	for st in statuses:
		for m in st.def.modifiers:
			if m["stat"] == name:
				if m["op"] == "add":
					add += int(m["value"]) * st.stacks
				else:
					mul += int(m["value"]) * st.stacks
	for m in perm_mods:
		if m["stat"] == name:
			if m["op"] == "add":
				add += int(m["value"])
			else:
				mul += int(m["value"])
	var v: int = int(base.get(name, 0)) + add
	if name in SIGNED_STATS:
		return v * maxi(0, 1000 + mul) / 1000
	return maxi(0, v * maxi(0, 1000 + mul) / 1000)


func can_act() -> bool:
	return alive and lock_ms <= 0 and not has_flag("stun")


func can_cast_skills() -> bool:
	return can_act() and not has_flag("silence")
