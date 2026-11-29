class_name HeroDef
extends RefCounted
## Définition statique d'un héros (lecture seule après chargement).

var id: String
var name_key: String
var title_key: String
var lore_key: String
var faction: String
var role: String
var rarity: String
var row_pref: String
var base_stats: StatsDef
var growth: Dictionary  # {hp, atk, def} par niveau
var skills: Dictionary  # {basic, active, passive, ultimate} -> skill id
var assets: Dictionary
var ai: Dictionary
var tags: PackedStringArray


static func from_dict(d: Dictionary) -> HeroDef:
	var h := HeroDef.new()
	h.id = d["id"]
	h.name_key = d["name_key"]
	h.title_key = d.get("title_key", "")
	h.lore_key = d.get("lore_key", "")
	h.faction = d["faction"]
	h.role = d["role"]
	h.rarity = d["rarity"]
	h.row_pref = d["row_pref"]
	h.base_stats = StatsDef.from_dict(d["base_stats"])
	h.growth = d["growth"]
	h.skills = d["skills"]
	h.assets = d["assets"]
	h.ai = d.get("ai", {"ult_policy": "asap"})
	h.tags = PackedStringArray(d.get("tags", []))
	return h
