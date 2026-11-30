extends Node
## Navigation de session : étape en cours, dernier combat (pour « Revoir »).
## La progression (campagne, héros, inventaire) vit dans la sauvegarde (GameState).

const BATTLE_SCENE := "res://scenes/battle/battle.tscn"
const MAIN_SCENE := "res://scenes/main/main.tscn"

var current_stage := ""
var current_mode := "campaign"
var current_context := ""
var replay_setup: Dictionary = {}   # setup du dernier combat (non vide = mode replay)
var last_setup: Dictionary = {}
var last_result: Dictionary = {}
var return_tab := 1                 # onglet à rouvrir au retour sur l'écran principal
const HOME_TAB := 1
var return_overlay := ""            # écran de mode à rouvrir au retour (tower | dungeons)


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
	start_battle("campaign", stage_id)


func start_tower() -> void:
	var f := TowerService.new(GameData.loader).current_floor(SaveService.game())
	if f > 0:
		start_battle("tower", str(f))


func start_dungeon(dungeon_id: String, tier: int) -> void:
	start_battle("dungeon", "%s:%d" % [dungeon_id, tier])


## Point d'entrée commun : mode (campaign | tower | dungeon) + identifiant de contexte.
func start_battle(mode: String, context_id: String) -> void:
	current_mode = mode
	current_context = context_id
	current_stage = context_id if mode == "campaign" else ""
	replay_setup = {}
	return_tab = HOME_TAB
	return_overlay = {"tower": "tower", "dungeon": "dungeons"}.get(mode, "")
	Analytics.log_event("battle_start", {"mode": mode, "id": context_id})
	get_tree().change_scene_to_file(BATTLE_SCENE)


func start_replay() -> void:
	replay_setup = last_setup.duplicate(true)
	get_tree().change_scene_to_file(BATTLE_SCENE)


func back_to_main() -> void:
	replay_setup = {}
	get_tree().change_scene_to_file(MAIN_SCENE)


static func _now() -> int:
	return int(Time.get_unix_time_from_system())


func _seed() -> int:
	return int(Time.get_ticks_usec() % 2147483647)


## Setup du combat courant (équipe du joueur telle que sauvegardée).
func build_current_setup() -> BattleSetup:
	match current_mode:
		"tower":
			return TowerService.new(GameData.loader).setup(SaveService.game(), int(current_context), _seed())
		"dungeon":
			var parts := current_context.split(":")
			return DungeonService.new(GameData.loader).setup(SaveService.game(), parts[0], int(parts[1]), _seed())
	return build_setup(current_stage if current_stage != "" else "ch1_s01")


## Setup d'un combat de campagne : équipe du joueur telle que sauvegardée.
func build_setup(stage_id: String) -> BattleSetup:
	var data := GameData.loader
	var st: StageDef = data.stages[stage_id]
	var s := BattleSetup.new()
	s.seed = _seed()
	s.stage_id = stage_id
	s.context_id = stage_id
	if SaveService.is_ready() and not SaveService.game().formation().is_empty():
		s.team_a = TeamBuilder.team_from_state(data, SaveService.game())
	else:
		s.team_a = TeamBuilder.starting_team(data, st.recommended_level)
	s.team_b = TeamBuilder.stage_team(data, stage_id)
	s.max_ms = st.time_limit_ms
	s.ult_mode_a = "manual"   # l'auto du joueur passe par des entrées enregistrées
	return s


## Titre affiché en combat.
func battle_title(setup: BattleSetup) -> String:
	var data := GameData.loader
	match setup.mode:
		"tower":
			return tr("tower.floor") % int(setup.context_id)
		"dungeon":
			var parts := setup.context_id.split(":")
			return "%s · %s" % [tr(data.dungeons[parts[0]]["name_key"]), tr("dungeon.tier") % int(parts[1])]
	if setup.stage_id != "" and data.stages.has(setup.stage_id):
		var st: StageDef = data.stages[setup.stage_id]
		return tr("campaign.stage") % [data.chapters[st.chapter].index, st.index]
	return ""


func battle_bg(setup: BattleSetup) -> String:
	var data := GameData.loader
	match setup.mode:
		"tower":
			return TowerService.new(data).background(int(setup.context_id))
		"dungeon":
			return data.dungeons[setup.context_id.split(":")[0]]["battle_bg"]
	if data.stages.has(setup.stage_id):
		return data.stages[setup.stage_id].battle_bg
	return "BTL-BG-01"


## Combat suivant proposé après une victoire ({} = aucun).
func next_battle(setup: BattleSetup) -> Dictionary:
	match setup.mode:
		"tower":
			var f := TowerService.new(GameData.loader).current_floor(SaveService.game())
			return {"mode": "tower", "id": str(f)} if f > 0 else {}
		"dungeon":
			return {}
	var st: StageDef = GameData.loader.stages.get(setup.stage_id)
	if st == null:
		return {}
	var list := chapter_stages(st.chapter)
	return {"mode": "campaign", "id": list[st.index]} if st.index < list.size() else {}


## Résultat d'un combat (sauvegardé) + événements de tutoriel et déblocages.
func report_result(setup: BattleSetup, won: bool) -> Dictionary:
	var setup_dict := setup.to_dict()
	last_setup = setup_dict
	var res := {"mode": setup.mode, "won": won, "first_clear": false, "granted": {}}
	if SaveService.is_ready():
		var gs := SaveService.game()
		match setup.mode:
			"tower":
				res = TowerService.new(GameData.loader).complete(gs, int(setup.context_id), won)
			"dungeon":
				var parts := setup.context_id.split(":")
				res = DungeonService.new(GameData.loader).complete(gs, parts[0], int(parts[1]), won, _now())
			_:
				res = campaign().complete(gs, setup.stage_id, won)
				res["mode"] = "campaign"
				if res["first_clear"]:
					res["unlocked"] = Unlocks.new(GameData.loader).unlocked_by(setup.stage_id)
		SaveService.commit()
		SaveService.save_now()
	last_result = res
	Analytics.log_event("battle_end", {"mode": setup.mode, "id": setup.context_id, "won": won, "first_clear": res.get("first_clear", false)})
	if won and setup.mode == "campaign":
		EventBus.tutorial_event.emit("stage_cleared:" + setup.stage_id)
	return res
