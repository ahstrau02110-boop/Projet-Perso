class_name BattleFixture
extends RefCounted
## Fabrique de combats de test : unités synthétiques entièrement paramétrables,
## construites sur les vraies données (statuts, compétences) + compétences de test injectées.

static var _data: DataLoader


static func data() -> DataLoader:
	if _data == null:
		_data = DataLoader.new("res://data")
		_data.load_all()
		_inject_test_skills(_data)
	return _data


## Compétences minimales pour isoler une mécanique.
static func _inject_test_skills(d: DataLoader) -> void:
	_add(d, {"id": "t_basic", "kind": "basic", "targeting": {"side": "enemy", "selector": "nearest"},
		"effects": [{"type": "damage", "mult": 1000, "can_crit": true}]})
	_add(d, {"id": "t_basic_nocrit", "kind": "basic", "targeting": {"side": "enemy", "selector": "nearest"},
		"effects": [{"type": "damage", "mult": 1000, "can_crit": false}]})
	_add(d, {"id": "t_noop", "kind": "basic", "targeting": {"side": "self", "selector": "self"},
		"effects": [{"type": "energy", "amount": 0}]})
	_add(d, {"id": "t_ult_all", "kind": "ultimate", "energy_cost": 100, "targeting": {"side": "enemy", "selector": "all"},
		"effects": [{"type": "damage", "mult": 2000, "can_crit": false}]})


static func _add(d: DataLoader, raw: Dictionary) -> void:
	raw["name_key"] = "common.ok"
	raw["desc_key"] = "common.ok"
	d.skills[raw["id"]] = SkillDef.from_dict(raw)


## UnitSpec synthétique.
static func unit(slot: int, stats: Dictionary = {}, skills: Dictionary = {}, faction: String = "lune", extra: Dictionary = {}) -> Dictionary:
	var st := {"hp": 1000, "atk": 100, "def": 0, "spd": 100, "crit_rate": 0, "crit_dmg": 1500,
		"accuracy": 1000, "evasion": 0, "energy_on_attack": 10, "energy_on_hit": 5}
	st.merge(stats, true)
	var sk := {"basic": "t_basic_nocrit"}
	sk.merge(skills, true)
	var spec := {"kind": "enemy", "id": "test_unit", "faction": faction, "role": "dps", "level": 1, "slot": slot,
		"stats": st, "skills": sk, "ai": {"ult_policy": "asap"}, "is_boss": false, "phases": [], "scale": 1.0}
	spec.merge(extra, true)
	return spec


static func setup(team_a: Array, team_b: Array, seed: int = 1) -> BattleSetup:
	var s := BattleSetup.new()
	s.seed = seed
	for u in team_a:
		s.team_a.append(u)
	for u in team_b:
		s.team_b.append(u)
	return s


static func sim(team_a: Array, team_b: Array, seed: int = 1) -> BattleSimulator:
	return BattleSimulator.new(data(), setup(team_a, team_b, seed))


## Combat réel : équipe de départ contre une étape.
static func stage_setup(stage_id: String, seed: int, level: int = -1) -> BattleSetup:
	var d := data()
	var st: StageDef = d.stages[stage_id]
	var s := BattleSetup.new()
	s.seed = seed
	s.team_a = TeamBuilder.starting_team(d, level if level > 0 else st.recommended_level)
	s.team_b = TeamBuilder.stage_team(d, stage_id)
	s.max_ms = st.time_limit_ms
	return s


static func events_of(log: BattleLog, type: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for e in log.events:
		if e["type"] == type:
			out.append(e)
	return out
