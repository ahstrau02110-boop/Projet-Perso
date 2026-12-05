class_name SpeciesData
extends Resource
## Espèce de dragon : stats de base, arme de départ, passif, palette.

@export var id: StringName
@export var display_name: String = ""
@export var starting_weapon: WeaponData
## Remplace les valeurs de Stat.DEFAULTS (clé = id de stat).
@export var base_stats: Dictionary = {}
## Passif permanent de l'espèce (bonus de stats, source « species »).
@export var passive_modifiers: Array[StatModifier] = []
@export_multiline var description: String = ""

@export_group("Visuel")
@export var texture: Texture2D
@export var color: Color = Color(1.0, 0.5, 0.2)
