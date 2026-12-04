class_name Element
## Éléments (tags d'armes qui comptent pour les sets et les réactions) et libellés des tags.

const FIRE: StringName = &"feu"
const ICE: StringName = &"glace"
const LIGHTNING: StringName = &"foudre"
const POISON: StringName = &"poison"
const ROCK: StringName = &"roche"
const LIGHT: StringName = &"lumiere"

const ALL: Array[StringName] = [FIRE, ICE, LIGHTNING, POISON, ROCK, LIGHT]

const LABELS: Dictionary = {
	&"feu": "Feu", &"glace": "Glace", &"foudre": "Foudre", &"poison": "Poison", &"roche": "Roche",
	&"lumiere": "Lumière", &"zone": "zone", &"distance": "distance", &"melee": "mêlée", &"tresor": "trésor",
}

const COLORS: Dictionary = {
	&"feu": Color(1.0, 0.5, 0.15), &"glace": Color(0.55, 0.85, 1.0), &"foudre": Color(1.0, 0.95, 0.4),
	&"poison": Color(0.45, 0.9, 0.3), &"roche": Color(0.72, 0.6, 0.45), &"lumiere": Color(1.0, 0.88, 0.55),
}


static func label(tag: StringName) -> String:
	return str(LABELS.get(tag, tag))


static func color(element: StringName) -> Color:
	var value: Color = COLORS.get(element, Color.WHITE)
	return value


## Stat de dégâts propre à un élément (base 1.0, voir Stat.DEFAULTS).
static func damage_stat(element: StringName) -> StringName:
	return StringName("damage_" + element)


static func is_element(tag: StringName) -> bool:
	return ALL.has(tag)
