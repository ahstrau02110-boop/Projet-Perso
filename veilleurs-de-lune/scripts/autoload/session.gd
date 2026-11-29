extends Node
## État de session (non sauvegardé en P1) : progression de campagne en mémoire,
## étape en cours, dernier combat (pour « Revoir »). La persistance arrive en P2.

const BATTLE_SCENE := "res://scenes/battle/battle.tscn"
const MAIN_SCENE := "res://scenes/main/main.tscn"

var cleared: Dictionary = {}        # stage id -> true
var current_stage := ""
var replay_setup: Dictionary = {}   # setup du dernier combat (non vide = mode replay)
var last_setup: Dictionary = {}
var last_result: Dictionary = {}


func chapter_stages(chapter_id: String) -> PackedStringArray:
	var ch: ChapterDef = GameData.chapter(chapter_id)
	return ch.stages if ch else PackedStringArray()


## Première étape non terminée du chapitre (ou la dernière si tout est fini).
func next_stage(chapter_id: String) -> String:
	var stages := chapter_stages(chapter_id)
	for s in stages:
		if not cleared.has(s):
			return s
	return stages[stages.size() - 1] if not stages.is_empty() else ""


func is_unlocked(stage_id: String) -> bool:
	var st: StageDef = GameData.stage(stage_id)
	if st == null:
		return false
	if st.index == 1:
		return true
	var prev := chapter_stages(st.chapter)[st.index - 2]
	return cleared.has(prev)


func start_stage(stage_id: String) -> void:
	current_stage = stage_id
	replay_setup = {}
	Analytics.log_event("battle_start", {"stage": stage_id})
	get_tree().change_scene_to_file(BATTLE_SCENE)


func start_replay() -> void:
	replay_setup = last_setup.duplicate(true)
	get_tree().change_scene_to_file(BATTLE_SCENE)


func back_to_main() -> void:
	replay_setup = {}
	get_tree().change_scene_to_file(MAIN_SCENE)


## Construit le setup d'un combat de campagne (équipe de départ au niveau conseillé, P1).
func build_setup(stage_id: String) -> BattleSetup:
	var data := GameData.loader
	var st: StageDef = data.stages[stage_id]
	var s := BattleSetup.new()
	s.seed = int(Time.get_ticks_usec() % 2147483647)
	s.stage_id = stage_id
	s.team_a = TeamBuilder.starting_team(data, st.recommended_level)
	s.team_b = TeamBuilder.stage_team(data, stage_id)
	s.max_ms = st.time_limit_ms
	s.ult_mode_a = "manual"   # l'auto du joueur passe par des entrées enregistrées
	return s


func report_result(stage_id: String, won: bool, setup_dict: Dictionary) -> Dictionary:
	last_setup = setup_dict
	var first := won and not cleared.has(stage_id)
	if won:
		cleared[stage_id] = true
	last_result = {"stage": stage_id, "won": won, "first_clear": first}
	Analytics.log_event("battle_end", {"stage": stage_id, "won": won})
	return last_result
