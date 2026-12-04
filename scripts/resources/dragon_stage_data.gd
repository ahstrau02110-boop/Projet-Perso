class_name DragonStageData
extends Resource
## Stade d'évolution du dragon (visuel uniquement : la hitbox ne change pas).

@export var id: StringName
@export var display_name: String = ""
## Niveau à partir duquel le stade s'applique.
@export var required_level: int = 1
@export var visual_scale: float = 1.0
## Sprite du stade (prioritaire sur celui de l'espèce) ; sinon formes de substitution.
@export var texture: Texture2D
## Restes de coquille sur le dragon (premier stade).
@export var egg_shell: bool = false

@export_group("Aura")
## Rayon de l'aura (0 = aucune).
@export var aura_radius: float = 0.0
@export var aura_color: Color = Color(1, 0.85, 0.4, 0.35)

@export_group("Évolution")
@export var evolve_sound: AudioStream
