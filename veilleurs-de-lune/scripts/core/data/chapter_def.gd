class_name ChapterDef
extends RefCounted
## Définition d'un chapitre de campagne.

var id: String
var index: int
var name_key: String
var battle_bgs: PackedStringArray
var stages: PackedStringArray
var requires_chapter: String
var clear_rewards: Dictionary
var afk_profile: Dictionary


static func from_dict(d: Dictionary) -> ChapterDef:
	var c := ChapterDef.new()
	c.id = d["id"]
	c.index = d["index"]
	c.name_key = d["name_key"]
	c.battle_bgs = PackedStringArray(d["battle_bgs"])
	c.stages = PackedStringArray(d["stages"])
	c.requires_chapter = d.get("unlock", {}).get("requires_chapter", "")
	c.clear_rewards = d.get("clear_rewards", {})
	c.afk_profile = d.get("afk_profile", {})
	return c
