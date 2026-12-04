class_name StatusSet
extends RefCounted
## Statuts actifs sur un ennemi. Tableaux parallèles (peu d'entrées, aucune allocation au tick).

var _data: Array[StatusData] = []
var _time_left: PackedFloat32Array = []
var _tick_timer: PackedFloat32Array = []
var _stacks: PackedInt32Array = []
var _power: PackedFloat32Array = []
## Statut déjà amplifié (réaction Lumière) : pas de cumul exponentiel.
var _amplified: PackedByteArray = []


func clear() -> void:
	_data.clear()
	_time_left.clear()
	_tick_timer.clear()
	_stacks.clear()
	_power.clear()
	_amplified.clear()


func is_empty() -> bool:
	return _data.is_empty()


## Applique (ou rafraîchit / cumule) un statut. `power` = dégâts par tick pour un cumul.
## Retourne false si la cible est immunisée.
func apply(status: StatusData, power: float, is_boss: bool) -> bool:
	var duration: float = status.duration * (status.boss_duration_multiplier if is_boss else 1.0)
	if duration <= 0.0:
		return false
	var index: int = _index_of(status.family_id())
	if index >= 0 and _data[index] != status:
		# Version améliorée (ou d'origine) du même statut : elle prend la place.
		_data[index] = status
	if index < 0:
		_data.append(status)
		_time_left.append(duration)
		_tick_timer.append(status.tick_interval)
		_stacks.append(1)
		_power.append(power)
		_amplified.append(0)
		return true
	_time_left[index] = maxf(_time_left[index], duration)
	if _stacks[index] < status.max_stacks:
		_stacks[index] += 1
		_power[index] += power
	else:
		# Au plafond de cumuls, on garde la meilleure puissance moyenne.
		_power[index] = maxf(_power[index], power * _stacks[index])
	return true


## Vrai si un statut de cet id ou de cette famille est actif.
func has(status_id: StringName) -> bool:
	return _index_of(status_id) >= 0


func stacks_of(status_id: StringName) -> int:
	var index: int = _index_of(status_id)
	return _stacks[index] if index >= 0 else 0


func power_of(status_id: StringName) -> float:
	var index: int = _index_of(status_id)
	return _power[index] if index >= 0 else 0.0


func size() -> int:
	return _data.size()


func status_at(index: int) -> StatusData:
	return _data[index]


func power_at(index: int) -> float:
	return _power[index]


func remove(status_id: StringName) -> void:
	var index: int = _index_of(status_id)
	if index >= 0:
		_remove(index)


func _index_of(status_id: StringName) -> int:
	for i: int in _data.size():
		if _data[i].id == status_id or _data[i].family == status_id:
			return i
	return -1


## Fait avancer les statuts ; retourne les dégâts à infliger cette frame.
func tick(delta: float) -> float:
	var damage: float = 0.0
	var i: int = _data.size() - 1
	while i >= 0:
		var status: StatusData = _data[i]
		if status.effect == StatusData.Effect.DAMAGE_OVER_TIME:
			_tick_timer[i] -= delta
			while _tick_timer[i] <= 0.0:
				_tick_timer[i] += status.tick_interval
				damage += _power[i]
		_time_left[i] -= delta
		if _time_left[i] <= 0.0:
			_remove(i)
		i -= 1
	return damage


## Multiplie la puissance des statuts pas encore amplifiés ; retourne vrai si au moins un l'a été.
func amplify(multiplier: float) -> bool:
	var done: bool = false
	for i: int in _data.size():
		if _amplified[i] == 0:
			_amplified[i] = 1
			_power[i] *= multiplier
			_time_left[i] = maxf(_time_left[i], _data[i].duration)
			done = true
	return done


func is_blind() -> bool:
	for status: StatusData in _data:
		if status.effect == StatusData.Effect.BLIND:
			return true
	return false


## Multiplicateur de vitesse de déplacement (0 si étourdi).
func speed_factor() -> float:
	var factor: float = 1.0
	for status: StatusData in _data:
		match status.effect:
			StatusData.Effect.STUN:
				return 0.0
			StatusData.Effect.SLOW:
				factor = minf(factor, status.slow_factor)
	return factor


## Teinte du statut le plus prioritaire, ou blanc.
func tint() -> Color:
	var best: StatusData = null
	for status: StatusData in _data:
		if best == null or status.tint_priority > best.tint_priority:
			best = status
	return best.tint if best != null else Color.WHITE


func _remove(index: int) -> void:
	_data.remove_at(index)
	_time_left.remove_at(index)
	_tick_timer.remove_at(index)
	_stacks.remove_at(index)
	_power.remove_at(index)
	_amplified.remove_at(index)
