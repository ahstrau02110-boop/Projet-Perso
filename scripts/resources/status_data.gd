class_name StatusData
extends Resource
## Statut appliqué aux ennemis (brûlure, gel, poison, étourdissement…).
## La puissance (dégâts par tick et par cumul) vient de l'arme qui l'applique.

enum Effect { DAMAGE_OVER_TIME, SLOW, STUN, BLIND }

@export var id: StringName
## Famille (« burn » pour Brûlure et ses versions améliorées). Vide = id.
@export var family: StringName
@export var display_name: String = ""
## Élément du statut (réactions entre éléments).
@export var element: StringName
@export var effect: Effect = Effect.DAMAGE_OVER_TIME
@export var duration: float = 3.0
## Intervalle entre deux ticks de dégâts (DAMAGE_OVER_TIME).
@export var tick_interval: float = 0.5
## Cumuls maximum : chaque cumul ajoute sa puissance aux ticks. 1 = rafraîchissement simple.
@export var max_stacks: int = 1
## Facteur de vitesse pendant le statut (SLOW) : 0.5 = moitié moins vite.
@export_range(0.0, 1.0) var slow_factor: float = 0.5
## Durée sur les boss : × cette valeur (0 = immunisés).
@export var boss_duration_multiplier: float = 0.5
@export var tint: Color = Color.WHITE
## Priorité d'affichage de la teinte quand plusieurs statuts sont actifs.
@export var tint_priority: int = 0
## À la mort de l'ennemi, le statut se propage aux ennemis dans ce rayon (0 = non).
@export var spread_radius: float = 0.0


func family_id() -> StringName:
	return family if family != &"" else id
