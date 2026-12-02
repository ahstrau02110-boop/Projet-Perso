class_name ItemData
extends Resource
## Objet de boutique : modificateurs de stats permanents pour la run, cumulables.

@export var id: StringName
@export var display_name: String = ""
## Texte en plus des modificateurs (effets spéciaux à venir).
@export_multiline var description: String = ""
@export var modifiers: Array[StatModifier] = []
@export var base_price: int = 15
@export_range(1, 4) var rarity: int = 1
@export var in_shop: bool = true
@export var tags: PackedStringArray = []

@export_group("Visuel")
@export var icon: Texture2D
@export var color: Color = Color(0.7, 0.7, 0.9)


func describe() -> String:
	var lines: PackedStringArray = []
	for modifier: StatModifier in modifiers:
		lines.append(modifier.describe())
	if not description.is_empty():
		lines.append(description)
	return "\n".join(lines)
