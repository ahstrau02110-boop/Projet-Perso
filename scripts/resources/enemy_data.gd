class_name EnemyData
extends Resource
## Définition d'un ennemi. Sans texture, un placeholder coloré est dessiné.

## CHASE : fonce vers le dragon. ERRATIC : zigzague en approchant (harpies).
enum Movement { CHASE, ERRATIC }

@export var id: StringName
@export var display_name: String = ""
@export_range(1, 4) var tier: int = 1
@export var max_hp: float = 6.0
@export var speed: float = 150.0
@export var contact_damage: float = 2.0
@export var radius: float = 20.0
@export_range(0.0, 1.0) var knockback_resistance: float = 0.0
@export var xp_value: float = 1.0
## Monnaie méta « gemmes » donnée à la mort (boss, élites).
@export var gem_reward: int = 0
## Boss : barre de vie dédiée, ignore le multiplicateur de PV de la vague.
@export var is_boss: bool = false

@export_group("Comportement")
@export var movement: Movement = Movement.CHASE
## Distance que l'ennemi cherche à garder (tireurs) ; 0 = corps à corps.
@export var preferred_distance: float = 0.0
@export var attacks: Array[EnemyAttackData] = []

@export_group("Visuel")
@export var texture: Texture2D
@export var color: Color = Color(0.9, 0.3, 0.3)
@export var placeholder_kind: PlaceholderShape.Kind = PlaceholderShape.Kind.CIRCLE
