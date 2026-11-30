class_name CampaignProgress
extends RefCounted
## Progression de campagne persistante : étapes terminées, déverrouillage,
## première victoire (récompenses une seule fois), étape de référence pour l'AFK.

var data: DataLoader


func _init(data_loader: DataLoader) -> void:
	data = data_loader


## Chapitres triés par index.
func chapters() -> Array[ChapterDef]:
	var out: Array[ChapterDef] = []
	for id in data.chapters:
		out.append(data.chapters[id])
	out.sort_custom(func(a: ChapterDef, b: ChapterDef) -> bool: return a.index < b.index)
	return out


## Toutes les étapes dans l'ordre global (ch1_s01 … chN_s10).
func all_stages() -> PackedStringArray:
	var out := PackedStringArray()
	for ch in chapters():
		out.append_array(ch.stages)
	return out


func is_cleared(state: GameState, stage_id: String) -> bool:
	return stage_id in state.cleared()


func chapter_unlocked(state: GameState, chapter_id: String) -> bool:
	var ch: ChapterDef = data.chapters[chapter_id]
	if ch.requires_chapter == "":
		return true
	return chapter_cleared(state, ch.requires_chapter)


func chapter_cleared(state: GameState, chapter_id: String) -> bool:
	for s in data.chapters[chapter_id].stages:
		if not is_cleared(state, s):
			return false
	return true


func is_unlocked(state: GameState, stage_id: String) -> bool:
	var st: StageDef = data.stages[stage_id]
	if not chapter_unlocked(state, st.chapter):
		return false
	if st.index == 1:
		return true
	return is_cleared(state, data.chapters[st.chapter].stages[st.index - 2])


func next_stage(state: GameState, chapter_id: String) -> String:
	var stages: PackedStringArray = data.chapters[chapter_id].stages
	for s in stages:
		if not is_cleared(state, s):
			return s
	return stages[stages.size() - 1]


## Prochaine étape à jouer sur toute la campagne ("" si tout est terminé).
func frontier(state: GameState) -> String:
	for s in all_stages():
		if not is_cleared(state, s):
			return s if is_unlocked(state, s) else ""
	return ""


## Étape de référence des gains AFK : la plus avancée terminée ("" si aucune).
func afk_stage(state: GameState) -> String:
	var best := ""
	for s in all_stages():
		if is_cleared(state, s):
			best = s
	return best


## Enregistre un résultat. Victoire inédite → récompenses de première victoire versées.
func complete(state: GameState, stage_id: String, won: bool) -> Dictionary:
	var res := {"stage": stage_id, "won": won, "first_clear": false, "granted": {}}
	if not won:
		return res
	QuestTracker.record(state, "battle_win")
	if is_cleared(state, stage_id):
		return res
	state.cleared().append(stage_id)
	res["first_clear"] = true
	QuestTracker.record(state, "campaign_clear")
	QuestTracker.record_best(state, "campaign", state.cleared().size())
	var st: StageDef = data.stages[stage_id]
	res["granted"] = Rewards.grant(data, state, st.first_clear_rewards, "first_clear:" + stage_id)
	# fin de chapitre : bonus de chapitre
	var ch: ChapterDef = data.chapters[st.chapter]
	if chapter_cleared(state, st.chapter) and not ch.clear_rewards.is_empty():
		res["granted"] = Rewards.merge(res["granted"], Rewards.grant(data, state, ch.clear_rewards, "chapter_clear:" + ch.id))
		res["chapter_cleared"] = ch.id
		if state.data["campaign"]["chapter"] == ch.id:
			for c in chapters():
				if c.index == ch.index + 1:
					state.data["campaign"]["chapter"] = c.id
	return res
