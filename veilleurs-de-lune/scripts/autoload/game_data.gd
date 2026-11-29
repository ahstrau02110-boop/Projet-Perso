extends Node
## Autoload : accès en lecture au contenu validé (héros, compétences, chapitres…).

var loader: DataLoader
var is_valid := false


func _ready() -> void:
	reload()


func reload(root: String = "res://data") -> bool:
	loader = DataLoader.new(root)
	is_valid = loader.load_all()
	var report := loader.report()
	for e in loader.errors:
		push_error("GameData : " + e)
	for w in loader.warnings:
		push_warning("GameData : " + w)
	Assets.registry = loader.asset_registry
	EventBus.data_loaded.emit(report)
	return is_valid


func rules() -> Dictionary:
	return loader.rules


func hero(id: String) -> HeroDef:
	return loader.heroes.get(id)


func skill(id: String) -> SkillDef:
	return loader.skills.get(id)


func status(id: String) -> StatusDef:
	return loader.statuses.get(id)


func enemy(id: String) -> EnemyDef:
	return loader.enemies.get(id)


func chapter(id: String) -> ChapterDef:
	return loader.chapters.get(id)


func stage(id: String) -> StageDef:
	return loader.stages.get(id)


func rarity_color(rarity: String) -> Color:
	return Color(loader.rules["rarities"][rarity]["color"])


func faction_color(faction: String) -> Color:
	return Color(loader.rules["factions"][faction]["color"])
