class_name Stats
extends RefCounted
## Système de stats unique. Valeur finale = (base + Σ ajouts) × Π multiplicateurs.
## Les bonus sont regroupés par source (item, niveau, idle, synergie…) pour pouvoir être retirés.

signal changed(stat: StringName)

var _base: Dictionary = {}
## source (StringName) -> Array[StatModifier]
var _sources: Dictionary = {}
var _cache: Dictionary = {}


func _init() -> void:
	_base = Stat.DEFAULTS.duplicate()


func set_base(stat: StringName, value: float) -> void:
	_base[stat] = value
	_invalidate(stat)


func get_base(stat: StringName) -> float:
	var value: float = _base.get(stat, 0.0)
	return value


func add_modifiers(source: StringName, modifiers: Array[StatModifier]) -> void:
	if not _sources.has(source):
		var empty: Array[StatModifier] = []
		_sources[source] = empty
	var list: Array[StatModifier] = _sources[source]
	for modifier: StatModifier in modifiers:
		list.append(modifier)
		_invalidate(modifier.stat)


func remove_source(source: StringName) -> void:
	if not _sources.has(source):
		return
	var list: Array[StatModifier] = _sources[source]
	_sources.erase(source)
	for modifier: StatModifier in list:
		_invalidate(modifier.stat)


func has_source(source: StringName) -> bool:
	return _sources.has(source)


func get_value(stat: StringName) -> float:
	if _cache.has(stat):
		return _cache[stat]
	var total: float = get_base(stat)
	var mult: float = 1.0
	for list: Array in _sources.values():
		for modifier: StatModifier in list:
			if modifier.stat == stat:
				total += modifier.flat
				mult *= modifier.multiplier
	var value: float = total * mult
	_cache[stat] = value
	return value


func _invalidate(stat: StringName) -> void:
	_cache.erase(stat)
	changed.emit(stat)
