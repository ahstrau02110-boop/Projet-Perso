class_name StateFixture
extends RefCounted
## État de jeu neuf (équipe de départ) sur les vraies données.


static func data() -> DataLoader:
	return BattleFixture.data()


static func fresh(gold: int = 0, hero_xp: int = 0) -> GameState:
	var d := data()
	var prog := HeroProgression.new(d)
	var starters := {}
	for e in d.starting_team["heroes"]:
		starters[e["hero"]] = prog.start_stars(e["hero"])
	var raw := SaveSchema.default_state({"currencies": {"gold": gold, "gems": 0, "energy": 0}}, 1_700_000_000, starters, d.starting_team["heroes"])
	var gs := GameState.new(raw)
	gs.currencies()["hero_xp"] = hero_xp
	return gs
