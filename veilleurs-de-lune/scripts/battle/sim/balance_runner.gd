class_name BalanceRunner
extends RefCounted
## Rejoue N combats par étape avec l'équipe de départ au niveau conseillé
## (hypothèse P1 : la progression arrive en P2) et mesure taux de victoire et durée.


static func run_stage(data: DataLoader, stage_id: String, seeds: int, seed_offset: int = 0, team_level: int = -1) -> Dictionary:
	var st: StageDef = data.stages[stage_id]
	var lvl := team_level if team_level > 0 else st.recommended_level
	var wins := 0
	var timeouts := 0
	var total_ms := 0
	var win_ms := 0
	var survivors := 0
	for i in seeds:
		var s := BattleSetup.new()
		s.seed = 1000003 * (i + 1) + seed_offset
		s.team_a = TeamBuilder.starting_team(data, lvl)
		s.team_b = TeamBuilder.stage_team(data, stage_id)
		s.max_ms = st.time_limit_ms
		s.record_events = false
		var sim := BattleSimulator.new(data, s)
		sim.run_to_end()
		total_ms += sim.t_ms
		if sim.winner == BattleSimulator.TEAM_A:
			wins += 1
			win_ms += sim.t_ms
			survivors += sim.alive_count(BattleSimulator.TEAM_A)
		elif sim.end_reason == "timeout":
			timeouts += 1
	return {
		"stage": stage_id, "level": lvl, "seeds": seeds,
		"win_rate": float(wins) / seeds, "timeouts": timeouts,
		"avg_s": total_ms / 1000.0 / seeds,
		"avg_win_s": (win_ms / 1000.0 / wins) if wins > 0 else 0.0,
		"avg_survivors": (float(survivors) / wins) if wins > 0 else 0.0,
	}
