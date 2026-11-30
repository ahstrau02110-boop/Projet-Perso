class_name Unlocks
extends RefCounted
## Déblocage progressif : une fonction s'ouvre quand l'étape de campagne indiquée
## dans config/onboarding.json › unlocks est terminée (absente = toujours ouverte).

const FEATURES := ["summon", "quests", "shop", "tower", "dungeons", "guild", "arena"]

var data: DataLoader


func _init(data_loader: DataLoader) -> void:
	data = data_loader


func required_stage(feature: String) -> String:
	return data.onboarding.get("unlocks", {}).get(feature, "")


func is_unlocked(state: GameState, feature: String) -> bool:
	var st := required_stage(feature)
	return st == "" or st in state.cleared()


## Callable pratique pour QuestService.claim(…, unlocked).
func checker(state: GameState) -> Callable:
	return func(feature: String) -> bool: return is_unlocked(state, feature)


## Fonctions débloquées par la victoire sur `stage_id` (annonce à l'écran).
func unlocked_by(stage_id: String) -> PackedStringArray:
	var out := PackedStringArray()
	for f in FEATURES:
		if required_stage(f) == stage_id:
			out.append(f)
	return out
