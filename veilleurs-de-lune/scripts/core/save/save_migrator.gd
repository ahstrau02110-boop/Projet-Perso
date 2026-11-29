class_name SaveMigrator
extends RefCounted
## Applique les migrations successives v(n) -> v(n+1) jusqu'à la version courante.
## Chaque migration est un script de migrations/ exposant
##   static func migrate(data: Dictionary) -> Dictionary
## Registre injectable pour les tests.

## from_version -> Callable(data: Dictionary) -> Dictionary
var steps: Dictionary = {}
var current_version: int


func _init(target_version: int, registry: Dictionary = {}) -> void:
	current_version = target_version
	steps = registry


## Retourne {ok, data, from, to, error}
func migrate(data: Dictionary, from_version: int) -> Dictionary:
	if from_version > current_version:
		return {"ok": false, "data": data, "from": from_version, "to": from_version,
			"error": "sauvegarde v%d plus récente que le jeu (v%d)" % [from_version, current_version]}
	var v := from_version
	var d := data.duplicate(true)
	while v < current_version:
		if not steps.has(v):
			return {"ok": false, "data": data, "from": from_version, "to": v,
				"error": "migration manquante v%d -> v%d" % [v, v + 1]}
		var step: Callable = steps[v]
		d = step.call(d)
		v += 1
	return {"ok": true, "data": d, "from": from_version, "to": v, "error": ""}
