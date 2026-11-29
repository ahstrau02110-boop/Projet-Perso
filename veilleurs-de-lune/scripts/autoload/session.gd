extends Node
## Navigation de session : étape en cours, dernier combat (pour « Revoir »).
## La progression (campagne, héros, inventaire) vit dans la sauvegarde (GameState).

const BATTLE_SCENE := "res://scenes/battle/battle.tscn"
const MAIN_SCENE := "res://scenes/main/main.tscn"

var current_stage := ""
var replay_setup: Dictionary = {}   # setup du dernier combat (non vide = mode replay)
var last_setup: Dictionary = {}
var last_result: Dictionary = {}
var return_tab := 1                 # onglet à rouvrir au retour sur l'écran principal


func campaign() -> CampaignProgress:
	return CampaignProgress.new(GameData.loader)


func chapter_stages(chapter_id: String) -> PackedStringArray:
	var ch: ChapterDef = GameData.chapter(chapter_id)
	return ch.stages if ch else PackedStringArray()


func is_cleared(stage_id: String) -> bool:
	return SaveService.is_ready() and campaign().is_cleared(SaveService.game(), stage_id)


func is_unlocked(stage_id: String) -> bool:
	return SaveService.is_ready() and campaign().is_unlocked(SaveService.game(), stage_id)


func next_stage(chapter_id: String) -> String:
	return campaign().next_stage(SaveService.game(), chapter_id)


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


## Setup d'un combat de campagne : équipe du joueur telle que sauvegardée.
func build_setup(stage_id: String) -> BattleSetup:
	var data := GameData.loader
	var st: StageDef = data.stages[stage_id]
	var s := BattleSetup.new()
	s.seed = int(Time.get_ticks_usec() % 2147483647)
	s.stage_id = stage_id
	if SaveService.is_ready() and not SaveService.game().formation().is_empty():
		s.team_a = TeamBuilder.team_from_state(data, SaveService.game())
	else:
		s.team_a = TeamBuilder.starting_team(data, st.recommended_level)
	s.team_b = TeamBuilder.stage_team(data, stage_id)
	s.max_ms = st.time_limit_ms
	s.ult_mode_a = "manual"   # l'auto du joueur passe par des entrées enregistrées
	return s


## Résultat d'un combat : progression + récompenses de première victoire (sauvegardées).
func report_result(stage_id: String, won: bool, setup_dict: Dictionary) -> Dictionary:
	last_setup = setup_dict
	var res := {"stage": stage_id, "won": won, "first_clear": false, "granted": {}}
	if SaveService.is_ready():
		res = campaign().complete(SaveService.game(), stage_id, won)
		SaveService.commit()
		SaveService.save_now()
	last_result = res
	Analytics.log_event("battle_end", {"stage": stage_id, "won": won, "first_clear": res["first_clear"]})
	return res
