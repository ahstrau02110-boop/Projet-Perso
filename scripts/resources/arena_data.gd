class_name ArenaData
extends Resource
## Arène jouable : taille et palette du sol. Décor purement visuel (taches aléatoires reproductibles).

@export var id: StringName
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var size: Vector2 = Vector2(2400, 1500)

@export_group("Visuel")
@export var floor_color: Color = Color(0.96, 0.88, 0.72)
@export var grid_color: Color = Color(0.88, 0.78, 0.6)
@export var border_color: Color = Color(0.55, 0.38, 0.3)
@export var grid_step: float = 120.0
@export var decor_color: Color = Color(0, 0, 0, 0)
@export var decor_count: int = 0
