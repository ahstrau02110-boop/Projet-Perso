class_name ReactionData
extends Resource
## Réaction entre éléments : un coup d'une arme de l'élément A sur un ennemi portant un statut
## de l'élément B (ou l'inverse). `element_b = "*"` : n'importe quel statut.

enum Effect {
	## Explosion autour de la cible : dégâts = coup × multiplicateur + valeur × cumuls du statut consommé.
	EXPLOSION,
	## Le coup fait × valeur.
	BONUS_DAMAGE,
	## Passif : les chaînes rebondissent × valeur plus loin depuis la cible.
	CHAIN_RANGE,
	## Le statut de la cible se transmet aux ennemis proches (au plus `max_targets`).
	SPREAD_STATUS,
	## Les statuts de la cible gagnent × valeur de puissance (une fois par application).
	AMPLIFY,
}

@export var id: StringName
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var element_a: StringName
@export var element_b: StringName
@export var effect: Effect = Effect.EXPLOSION
@export var damage_multiplier: float = 1.0
@export var value: float = 1.0
@export var radius: float = 100.0
@export var max_targets: int = 5
## Statut appliqué par la réaction (ex. aveuglement de la Vapeur).
@export var apply_status: StatusData
@export var apply_power: float = 0.0
## Retire le statut déclencheur de la cible.
@export var consume: bool = true
## Gemmes à la première découverte (grimoire).
@export var gem_reward: int = 5
@export var color: Color = Color.WHITE


## Vrai si un coup d'élément `hit` sur un statut d'élément `status` déclenche la réaction.
func matches(hit: StringName, status: StringName) -> bool:
	if element_b == &"*":
		return hit == element_a and status != &""
	return (hit == element_a and status == element_b) or (hit == element_b and status == element_a)
