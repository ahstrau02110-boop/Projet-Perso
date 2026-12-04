class_name EnemyAttackData
extends Resource
## Attaque d'un ennemi ou d'un boss, déclenchée quand le dragon est à portée, toutes les `cooldown` s.
## Les dégâts sont multipliés par le multiplicateur de dégâts de la vague.

enum Kind {
	## Projectiles visés (éventail si plusieurs, cercle si écart ≥ 360°).
	PROJECTILE,
	## Zones au sol annoncées, qui blessent après `windup` (sous le dragon, puis autour).
	GROUND_ZONE,
	## Arrêt pendant `windup`, puis charge en ligne droite.
	CHARGE,
	## Invoque des renforts autour de l'ennemi.
	SUMMON,
	## Cône annoncé pendant `windup` : blesse et ralentit fortement le dragon s'il y est encore.
	GAZE,
}

@export var kind: Kind = Kind.PROJECTILE
@export var cooldown: float = 3.0
@export var attack_range: float = 500.0
@export var damage: float = 2.0
## Temps d'annonce (zones, charge, regard).
@export var windup: float = 0.8
@export var count: int = 1
@export var spread_degrees: float = 20.0
## Projectile : vitesse et rayon. Charge : vitesse.
@export var speed: float = 320.0
@export var radius: float = 10.0
## Charge : durée de la ruée. Regard : durée du ralentissement.
@export var duration: float = 0.6
## Regard : ouverture du cône (degrés) et facteur de vitesse du dragon.
@export var angle_degrees: float = 60.0
@export_range(0.0, 1.0) var slow_factor: float = 0.3
## Invocation.
@export var summon: EnemyData
@export var color: Color = Color(0.95, 0.35, 0.3)
