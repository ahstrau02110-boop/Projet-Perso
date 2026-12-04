class_name SetTierData
extends Resource
## Palier d'un set d'élément : actif dès `threshold` points (somme des niveaux des armes de l'élément).
## Les paliers se cumulent.

@export var threshold: int = 2
@export var modifiers: Array[StatModifier] = []
## Statuts remplacés par une version améliorée (même index dans `status_to`).
@export var status_from: Array[StatusData] = []
@export var status_to: Array[StatusData] = []
## Texte affiché en plus des modificateurs (effets spéciaux).
@export var description: String = ""


func describe() -> String:
	var lines: PackedStringArray = []
	for modifier: StatModifier in modifiers:
		lines.append(modifier.describe())
	if not description.is_empty():
		lines.append(description)
	return ", ".join(lines)
