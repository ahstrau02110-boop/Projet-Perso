class_name WeaponData
extends Resource
## Définition d'une arme. `weapon_scene` porte le comportement (projectile, cône, aura…).
## Les 4 niveaux et le statut appliqué arrivent en Phase 2-3.

@export var id: StringName
@export var display_name: String = ""
@export var tags: PackedStringArray = []
@export var weapon_scene: PackedScene

@export_group("Combat")
@export var damage: float = 6.0
@export var cooldown: float = 0.6
@export var attack_range: float = 500.0
@export var knockback: float = 120.0

@export_group("Projectile")
@export var projectile_speed: float = 900.0
@export var projectile_count: int = 1
@export var spread_degrees: float = 12.0
@export var pierce: int = 0
@export var projectile_radius: float = 10.0

@export_group("Visuel")
@export var projectile_texture: Texture2D
@export var color: Color = Color(1.0, 0.6, 0.2)
