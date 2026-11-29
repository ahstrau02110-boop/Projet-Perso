class_name TeamBuilder
extends RefCounted
## Construit les UnitSpec (Dictionary sérialisable) à partir des définitions.
## Stats au niveau L : base + croissance × (L - 1) pour hp/atk/def.


static func hero_spec(data: DataLoader, hero_id: String, level: int, slot: int) -> Dictionary:
	var h: HeroDef = data.heroes[hero_id]
	return _spec("hero", h.id, h.faction, h.role, level, slot, h.base_stats, h.growth, h.skills, h.ai, false, [], 1.0)


static func enemy_spec(data: DataLoader, enemy_id: String, level: int, slot: int) -> Dictionary:
	var e: EnemyDef = data.enemies[enemy_id]
	return _spec("enemy", e.id, e.faction, e.role, level, slot, e.base_stats, e.growth, e.skills, e.ai, e.is_boss, e.phases, e.scale)


static func stage_team(data: DataLoader, stage_id: String) -> Array[Dictionary]:
	var st: StageDef = data.stages[stage_id]
	var out: Array[Dictionary] = []
	for f in st.formation:
		out.append(enemy_spec(data, f["unit"], int(f["level"]), int(f["slot"])))
	return out


## Équipe de départ (data/config/starting_team.json) au niveau demandé.
static func starting_team(data: DataLoader, level: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for e in data.starting_team.get("heroes", []):
		out.append(hero_spec(data, e["hero"], level, int(e["slot"])))
	return out


static func _spec(kind: String, id: String, faction: String, role: String, level: int, slot: int,
		bs: StatsDef, growth: Dictionary, skills: Dictionary, ai: Dictionary, boss: bool,
		phases: Array, scale: float) -> Dictionary:
	var stats := bs.to_dict()
	var l := maxi(1, level) - 1
	stats["hp"] = bs.hp + int(growth["hp"]) * l
	stats["atk"] = bs.atk + int(growth["atk"]) * l
	stats["def"] = bs.def + int(growth["def"]) * l
	return {
		"kind": kind, "id": id, "faction": faction, "role": role, "level": level, "slot": slot,
		"stats": stats, "skills": skills.duplicate(), "ai": ai.duplicate(), "is_boss": boss,
		"phases": phases.duplicate(true), "scale": scale,
	}


## Équipe du joueur depuis la sauvegarde : formation, niveaux, étoiles, éveil, équipement.
static func team_from_state(data: DataLoader, state: GameState) -> Array[Dictionary]:
	var prog := HeroProgression.new(data)
	var out: Array[Dictionary] = []
	for f in state.formation():
		var hid: String = f["hero"]
		if not state.has_hero(hid):
			continue
		var h: HeroDef = data.heroes[hid]
		var spec := _spec("hero", h.id, h.faction, h.role, int(state.hero(hid)["level"]), int(f["slot"]),
			h.base_stats, h.growth, h.skills, h.ai, false, [], 1.0)
		spec["stats"] = prog.final_stats(state, hid)
		out.append(spec)
	return out
