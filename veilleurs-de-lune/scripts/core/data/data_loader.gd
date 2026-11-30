class_name DataLoader
extends RefCounted
## Charge et valide tout le contenu de data/ :
##  1. validation de chaque fichier contre son schéma JSON ;
##  2. construction des définitions typées ;
##  3. vérification des références croisées (skills, statuts, clés de loc, assets) ;
##  4. règles sémantiques (cohérence chapitre/étape, type de compétence par emplacement…).
## Logique pure (aucun autoload) : utilisée par GameData, validate_data.gd et les tests.

const ENTITY_TYPES := {
	"hero": {"dir": "heroes", "schema": "hero.schema.json"},
	"skill": {"dir": "skills", "schema": "skill.schema.json"},
	"status": {"dir": "statuses", "schema": "status.schema.json"},
	"enemy": {"dir": "enemies", "schema": "enemy.schema.json"},
	"chapter": {"dir": "chapters", "schema": "chapter.schema.json"},
	"stage": {"dir": "stages", "schema": "stage.schema.json"},
	"rig": {"dir": "rigs", "schema": "rig.schema.json"},
	"item": {"dir": "items", "schema": "item.schema.json"},
	"equipment": {"dir": "equipment", "schema": "equipment.schema.json"},
	"set": {"dir": "sets", "schema": "set.schema.json"},
	"banner": {"dir": "banners", "schema": "banner.schema.json"},
	"quest": {"dir": "quests", "schema": "quest.schema.json"},
	"dungeon": {"dir": "dungeons", "schema": "dungeon.schema.json"},
}

var root: String
var schema_dir: String
var errors: PackedStringArray = []
var warnings: PackedStringArray = []

## type -> {id -> Dictionary brut normalisé}
var raw: Dictionary = {}
var heroes: Dictionary = {}    # id -> HeroDef
var skills: Dictionary = {}    # id -> SkillDef
var statuses: Dictionary = {}  # id -> StatusDef
var enemies: Dictionary = {}   # id -> EnemyDef
var chapters: Dictionary = {}  # id -> ChapterDef
var stages: Dictionary = {}    # id -> StageDef
var rigs: Dictionary = {}      # id -> Dictionary (gabarit de squelette)
var rules: Dictionary = {}
var starting_team: Dictionary = {}
var progression: Dictionary = {}
var items: Dictionary = {}      # id -> Dictionary (matériaux, fragments)
var equipment: Dictionary = {}  # id -> Dictionary (définitions d'équipement)
var sets: Dictionary = {}       # id -> Dictionary
var banners: Dictionary = {}    # id -> Dictionary
var quests: Dictionary = {}     # id -> Dictionary
var dungeons: Dictionary = {}   # id -> Dictionary
var quests_config: Dictionary = {}
var tower: Dictionary = {}
var shop: Dictionary = {}
var onboarding: Dictionary = {}
var arena: Dictionary = {}
var guild: Dictionary = {}
var asset_registry: AssetRegistry
var loc_keys: Dictionary = {}  # clé -> true

var _validator := SchemaValidator.new()


## `schemas_path` vide = <data_root>/schemas (les tests pointent sur les vrais schémas).
func _init(data_root: String = "res://data", schemas_path: String = "") -> void:
	root = data_root
	schema_dir = schemas_path if schemas_path != "" else data_root.path_join("schemas")


## Point d'entrée. Retourne true si aucune erreur.
func load_all() -> bool:
	errors.clear()
	warnings.clear()
	errors.append_array(_validator.load_schema_dir(schema_dir))
	if not errors.is_empty():
		return false
	_load_loc_keys()
	_load_asset_registry()
	_load_rules()
	_load_optional_config("config/starting_team.json", "starting_team.schema.json", "starting_team")
	_load_optional_config("config/progression.json", "progression.schema.json", "progression")
	_load_optional_config("config/quests.json", "quests_config.schema.json", "quests_config")
	_load_optional_config("config/tower.json", "tower.schema.json", "tower")
	_load_optional_config("config/shop.json", "shop.schema.json", "shop")
	_load_optional_config("config/onboarding.json", "onboarding.schema.json", "onboarding")
	_load_optional_config("config/arena.json", "arena.schema.json", "arena")
	_load_optional_config("config/guild.json", "guild.schema.json", "guild")
	for type in ENTITY_TYPES.keys():
		_load_type(type)
	_build_defs()
	_check_refs()
	_check_semantics()
	return errors.is_empty()


func report() -> Dictionary:
	var counts := {}
	for type in ENTITY_TYPES.keys():
		counts[type] = raw.get(type, {}).size()
	return {
		"ok": errors.is_empty(),
		"errors": errors,
		"warnings": warnings,
		"counts": counts,
		"loc_keys": loc_keys.size(),
		"assets": asset_registry.summary() if asset_registry else {},
	}


func _load_type(type: String) -> void:
	var info: Dictionary = ENTITY_TYPES[type]
	var dir_path := root.path_join(info["dir"])
	raw[type] = {}
	var dir := DirAccess.open(dir_path)
	if dir == null:
		warnings.append("Dossier absent : %s (aucun %s)" % [dir_path, type])
		return
	var files := Array(dir.get_files())
	files.sort()  # ordre stable, indépendant du système de fichiers
	for file: String in files:
		if not file.ends_with(".json"):
			continue
		var path := dir_path.path_join(file)
		var data: Variant = JsonUtil.read_json(path, errors)
		if data == null:
			continue
		var errs := _validator.validate(data, info["schema"], path)
		if not errs.is_empty():
			errors.append_array(errs)
			continue
		data = JsonUtil.normalize_ints(data)
		var id: String = data["id"]
		if id != file.get_basename():
			errors.append("%s : l'id '%s' doit correspondre au nom du fichier" % [path, id])
		if raw[type].has(id):
			errors.append("%s : id '%s' dupliqué pour le type %s" % [path, id, type])
			continue
		raw[type][id] = data


func _load_rules() -> void:
	var path := root.path_join("config/game_rules.json")
	var data: Variant = JsonUtil.read_json(path, errors)
	if data == null:
		return
	var errs := _validator.validate(data, "game_rules.schema.json", path)
	errors.append_array(errs)
	if errs.is_empty():
		rules = JsonUtil.normalize_ints(data)


func _load_optional_config(rel: String, schema: String, field: String) -> void:
	var path := root.path_join(rel)
	if not FileAccess.file_exists(path):
		return
	var data: Variant = JsonUtil.read_json(path, errors)
	if data == null:
		return
	var errs := _validator.validate(data, schema, path)
	errors.append_array(errs)
	if errs.is_empty():
		set(field, JsonUtil.normalize_ints(data))


func _load_asset_registry() -> void:
	asset_registry = AssetRegistry.new()
	var path := root.path_join("assets/asset_registry.json")
	var data: Variant = JsonUtil.read_json(path, errors)
	if data == null:
		return
	var errs := _validator.validate(data, "asset_registry.schema.json", path)
	errors.append_array(errs)
	if errs.is_empty():
		asset_registry.load_from_dict(data)


func _load_loc_keys() -> void:
	var path := root.path_join("localization/strings.csv")
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		errors.append("%s : fichier de localisation introuvable" % path)
		return
	f.get_csv_line()
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() >= 1 and row[0] != "":
			loc_keys[row[0]] = true


func _build_defs() -> void:
	for id in raw.get("hero", {}):
		heroes[id] = HeroDef.from_dict(raw["hero"][id])
	for id in raw.get("skill", {}):
		skills[id] = SkillDef.from_dict(raw["skill"][id])
	for id in raw.get("status", {}):
		statuses[id] = StatusDef.from_dict(raw["status"][id])
	for id in raw.get("enemy", {}):
		enemies[id] = EnemyDef.from_dict(raw["enemy"][id])
	for id in raw.get("chapter", {}):
		chapters[id] = ChapterDef.from_dict(raw["chapter"][id])
	for id in raw.get("stage", {}):
		stages[id] = StageDef.from_dict(raw["stage"][id])
	for id in raw.get("rig", {}):
		rigs[id] = raw["rig"][id]
	for id in raw.get("item", {}):
		items[id] = raw["item"][id]
	for id in raw.get("equipment", {}):
		equipment[id] = raw["equipment"][id]
	for id in raw.get("set", {}):
		sets[id] = raw["set"][id]
	for id in raw.get("banner", {}):
		banners[id] = raw["banner"][id]
	for id in raw.get("quest", {}):
		quests[id] = raw["quest"][id]
	for id in raw.get("dungeon", {}):
		dungeons[id] = raw["dungeon"][id]


func _check_refs() -> void:
	for ref in _validator.pending_refs:
		var kind: String = ref["kind"]
		var value: String = ref["value"]
		match kind:
			"@loc":
				if not loc_keys.has(value):
					errors.append("%s : clé de localisation inconnue '%s'" % [ref["where"], value])
			"@asset":
				if asset_registry == null or not asset_registry.has(value):
					errors.append("%s : asset '%s' absent du registre" % [ref["where"], value])
			_:
				if not raw.get(kind, {}).has(value):
					errors.append("%s : %s inconnu '%s'" % [ref["where"], kind, value])


func _check_semantics() -> void:
	# Compétences : le type doit correspondre à l'emplacement
	for owner_type in ["hero", "enemy"]:
		for id in raw.get(owner_type, {}):
			var slots: Dictionary = raw[owner_type][id]["skills"]
			for slot in slots:
				var sk: SkillDef = skills.get(slots[slot])
				if sk and sk.kind != slot:
					errors.append("%s '%s' : la compétence '%s' est de type %s, attendu %s" % [owner_type, id, sk.id, sk.kind, slot])
	for id in skills:
		var sk: SkillDef = skills[id]
		if sk.kind == "active" and sk.cooldown_ms <= 0:
			errors.append("skill '%s' : une active exige cooldown_ms > 0" % id)
		if sk.kind == "passive" and sk.trigger.is_empty():
			errors.append("skill '%s' : une passive exige un trigger" % id)
		if sk.kind != "passive" and not sk.trigger.is_empty():
			errors.append("skill '%s' : seul une passive peut avoir un trigger" % id)
	# Statuts : max_stacks utile seulement en mode stack
	for id in statuses:
		var st: StatusDef = statuses[id]
		if st.stacking == "stack" and st.max_stacks < 2:
			warnings.append("status '%s' : stacking=stack avec max_stacks < 2" % id)
	# Chapitres / étapes
	for cid in chapters:
		var ch: ChapterDef = chapters[cid]
		for i in ch.stages.size():
			var st: StageDef = stages.get(ch.stages[i])
			if st == null:
				continue
			if st.chapter != cid:
				errors.append("chapter '%s' : l'étape '%s' déclare le chapitre '%s'" % [cid, st.id, st.chapter])
			if st.index != i + 1:
				errors.append("chapter '%s' : l'étape '%s' a l'index %d, attendu %d" % [cid, st.id, st.index, i + 1])
	for sid in stages:
		var st: StageDef = stages[sid]
		var ch: ChapterDef = chapters.get(st.chapter)
		if ch and not (sid in ch.stages):
			errors.append("stage '%s' : absente de la liste du chapitre '%s'" % [sid, st.chapter])
		var used: Array[int] = []
		for f in st.formation:
			if f["slot"] in used:
				errors.append("stage '%s' : slot %d occupé deux fois" % [sid, f["slot"]])
			used.append(f["slot"])
	# Boss : phases ordonnées par seuil décroissant
	for eid in enemies:
		var e: EnemyDef = enemies[eid]
		var last := 1001
		for p in e.phases:
			if p["hp_below"] >= last:
				errors.append("enemy '%s' : phases non triées par hp_below décroissant" % eid)
			last = p["hp_below"]
		if not e.phases.is_empty() and not e.is_boss:
			warnings.append("enemy '%s' : phases déclarées mais is_boss=false" % eid)
	# Bannières : taux = 1000 ‰, vedette légendaire présente dans le pool, pity cohérent, rareté du pool = rareté du héros
	for bid in banners:
		var b: Dictionary = banners[bid]
		var total := 0
		for r in b["rates"]:
			total += int(b["rates"][r])
		if total != 1000:
			errors.append("banner '%s' : somme des taux = %d ‰ (attendu 1000)" % [bid, total])
		if int(b["soft_pity"]["start"]) >= int(b["hard_pity"]):
			errors.append("banner '%s' : pity doux (%d) doit précéder le pity dur (%d)" % [bid, b["soft_pity"]["start"], b["hard_pity"]])
		for r in b["pool"]:
			for hid in b["pool"][r]:
				if heroes.has(hid) and heroes[hid].rarity != r:
					errors.append("banner '%s' : %s est %s, pas %s" % [bid, hid, heroes[hid].rarity, r])
		if b["kind"] == "beginner" and int(b.get("max_pulls", 0)) < int(b["hard_pity"]):
			errors.append("banner '%s' : novice sans garantie (max_pulls < hard_pity)" % bid)
		if b["kind"] == "featured":
			if not b.has("featured") or not (b["featured"] in b["pool"]["legendary"]):
				errors.append("banner '%s' : la vedette doit être un légendaire du pool" % bid)
	_check_p4_semantics()
	# Règles : le cycle de factions couvre les 5 factions
	if not rules.is_empty():
		var cycle: Array = rules["faction_cycle"]
		for f in rules["factions"]:
			if not (f in cycle):
				errors.append("game_rules : faction '%s' absente du cycle" % f)
		for r in rules["rarities"]:
			var frame: String = rules["rarities"][r]["frame"]
			if asset_registry and not asset_registry.has(frame):
				errors.append("game_rules : cadre de rareté '%s' absent du registre" % frame)


## Cohérence des contenus P4 (quêtes, tour, donjons, boutique, onboarding).
func _check_p4_semantics() -> void:
	for qid in quests:
		var q: Dictionary = quests[qid]
		var is_best: bool = q["key"] in ["campaign", "tower", "heroes"]
		if is_best != (q["source"] == "best"):
			errors.append("quest '%s' : source '%s' incompatible avec la clé '%s'" % [qid, q["source"], q["key"]])
		if q["kind"] != "achievement" and q["source"] == "best":
			errors.append("quest '%s' : un record ne peut être qu'un succès" % qid)
		if q["kind"] != "achievement" and not q.has("points"):
			errors.append("quest '%s' : points d'activité requis" % qid)
		if q.has("after") and quests.has(q["after"]):
			var prev: Dictionary = quests[q["after"]]
			if prev["key"] != q["key"] or int(prev["count"]) >= int(q["count"]):
				errors.append("quest '%s' : la précédente '%s' doit porter sur la même clé avec un objectif inférieur" % [qid, q["after"]])
	for kind in ["daily_chests", "weekly_chests"]:
		var last := 0
		for c in quests_config.get(kind, []):
			if int(c["points"]) <= last:
				errors.append("quests_config : %s non triés par points croissants" % kind)
			last = int(c["points"])
	if not tower.is_empty():
		for comp in tower["compositions"] + tower["boss_compositions"]:
			_check_slots("tower", comp)
		for comp in tower["boss_compositions"]:
			if not enemies.has(comp[0]["unit"]) or not enemies[comp[0]["unit"]].is_boss:
				errors.append("tower : une composition de boss doit commencer par un boss")
	for did in dungeons:
		var last_rec := 0
		for t in dungeons[did]["tiers"]:
			_check_slots("dungeon '%s'" % did, t["formation"])
			if int(t["recommended_level"]) <= last_rec:
				errors.append("dungeon '%s' : paliers non triés par niveau conseillé" % did)
			last_rec = int(t["recommended_level"])
	if not shop.is_empty():
		var ids := {}
		for o in shop["market"]["offers"]:
			if ids.has(o["id"]):
				errors.append("shop : offre '%s' dupliquée" % o["id"])
			ids[o["id"]] = true
			if (o["price"] as Dictionary).size() != 1:
				errors.append("shop : l'offre '%s' doit avoir un seul prix" % o["id"])
		if int(shop["market"]["slots"]) > ids.size():
			errors.append("shop : plus d'emplacements que d'offres au marché")
		var skus := {}
		for p in shop["packs"]:
			if skus.has(p["sku"]) or ids.has(p["id"]):
				errors.append("shop : pack '%s' (sku '%s') dupliqué" % [p["id"], p["sku"]])
			skus[p["sku"]] = true
			ids[p["id"]] = true
	if not guild.is_empty():
		var last_xp := -1
		for l in guild["levels"]:
			if int(l["xp"]) <= last_xp:
				errors.append("guild : niveaux non triés par XP croissante")
			last_xp = int(l["xp"])
	if not arena.is_empty():
		var last_rank := 0
		for r in arena["daily_rewards"]:
			if int(r["max_rank"]) <= last_rank:
				errors.append("arena : paliers de récompense non triés par rang")
			last_rank = int(r["max_rank"])
	for st in onboarding.get("steps", []):
		if st["advance"] == "event" and not st.has("event"):
			errors.append("onboarding : l'étape '%s' attend un événement" % st["id"])
		if st["advance"] == "event" and not st.has("anchor"):
			warnings.append("onboarding : l'étape '%s' n'indique aucun élément" % st["id"])


func _check_slots(where: String, comp: Array) -> void:
	var used: Array[int] = []
	for f in comp:
		if int(f["slot"]) in used:
			errors.append("%s : slot %d occupé deux fois" % [where, f["slot"]])
		used.append(int(f["slot"]))
