extends SceneTree
## Génère les défenses des bots d'arène (server/data/bots.json) à partir des vraies
## données : équipes de 4 à 5 héros, niveaux répartis entre level_min et level_max,
## cote initiale proportionnelle au niveau. Déterministe (graine fixe).
##   godot --headless --path . -s tools/gen_arena_bots.gd

const SYLLABLES := ["ae", "lun", "vor", "ka", "mir", "eth", "sel", "nor", "ri", "ash", "el", "dra", "vin", "or", "is", "th", "ya", "bel"]


func _init() -> void:
	var data := DataLoader.new()
	if not data.load_all():
		printerr(data.errors)
		quit(1)
		return
	var cfg: Dictionary = data.arena["bots"]
	var rng := RandomNumberGenerator.new()
	rng.seed = 424242
	var heroes: Array = data.heroes.keys()
	heroes.sort()
	var bots: Array = []
	var n := int(cfg["count"])
	for i in n:
		var t := float(i) / maxf(1.0, n - 1)
		var level := int(lerpf(cfg["level_min"], cfg["level_max"], t))
		var rating := int(lerpf(cfg["rating_min"], cfg["rating_max"], t))
		var pool := heroes.duplicate()
		var team: Array = []
		var size := 4 if level < 20 else 5
		for slot in size:
			var hid: String = pool.pop_at(rng.randi_range(0, pool.size() - 1))
			team.append(TeamBuilder.hero_spec(data, hid, level, slot))
		var power := 0
		for u in team:
			power += HeroProgression.power(u["stats"])
		bots.append({"id": "bot_%02d" % i, "name": _name(rng), "rating": rating, "power": power, "team": team})
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://server/data"))
	var f := FileAccess.open("res://server/data/bots.json", FileAccess.WRITE)
	f.store_string(JSON.stringify({"generated_by": "tools/gen_arena_bots.gd", "bots": bots}, "  ") + "\n")
	f.close()
	print("bots : %d" % bots.size())
	quit(0)


func _name(rng: RandomNumberGenerator) -> String:
	var s := ""
	for i in rng.randi_range(2, 3):
		s += SYLLABLES[rng.randi_range(0, SYLLABLES.size() - 1)]
	return s.capitalize()
