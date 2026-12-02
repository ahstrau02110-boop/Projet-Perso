class_name SpatialGrid
extends RefCounted
## Grille spatiale à taille fixe, reconstruite chaque frame par tri par comptage sur des tableaux compacts
## (aucune allocation par frame). Sert à la séparation entre ennemis sans O(n²).
## La taille de cellule doit être ≥ 2 × le plus grand rayon concerné.

const MAX_NEIGHBORS: int = 8

var cell_size: float = 64.0
var positions: PackedVector2Array = []
var radii: PackedFloat32Array = []

var _origin: Vector2 = Vector2.ZERO
var _cols: int = 1
var _rows: int = 1
## _starts[c] .. _starts[c + 1] = plage de _sorted occupée par la cellule c.
var _starts: PackedInt32Array = []
var _fill: PackedInt32Array = []
var _sorted: PackedInt32Array = []
var _cell_of: PackedInt32Array = []


func _init(area: Rect2, size: float = 64.0) -> void:
	cell_size = size
	_origin = area.position
	_cols = maxi(1, ceili(area.size.x / size))
	_rows = maxi(1, ceili(area.size.y / size))
	_starts.resize(_cols * _rows + 1)
	_fill.resize(_cols * _rows + 1)


## À appeler après avoir rempli `positions` et `radii` (même taille).
func rebuild() -> void:
	var count: int = positions.size()
	_cell_of.resize(count)
	_sorted.resize(count)
	_starts.fill(0)
	for i: int in count:
		var cell: int = _cell_index(positions[i])
		_cell_of[i] = cell
		_starts[cell + 1] += 1
	for c: int in _cols * _rows:
		_starts[c + 1] += _starts[c]
	for c: int in _cols * _rows + 1:
		_fill[c] = _starts[c]
	for i: int in count:
		var cell: int = _cell_of[i]
		_sorted[_fill[cell]] = i
		_fill[cell] += 1


## Poussée de séparation (somme des directions pondérées par le chevauchement) pour l'élément `index`.
func compute_push(index: int) -> Vector2:
	var pos: Vector2 = positions[index]
	var radius: float = radii[index]
	var cx: int = _cell_of[index] % _cols
	@warning_ignore("integer_division")
	var cy: int = _cell_of[index] / _cols
	var push: Vector2 = Vector2.ZERO
	var found: int = 0
	for y: int in range(maxi(0, cy - 1), mini(_rows, cy + 2)):
		for x: int in range(maxi(0, cx - 1), mini(_cols, cx + 2)):
			var cell: int = y * _cols + x
			for k: int in range(_starts[cell], _starts[cell + 1]):
				var other: int = _sorted[k]
				if other == index:
					continue
				var offset: Vector2 = pos - positions[other]
				var min_dist: float = radius + radii[other]
				var dist_sq: float = offset.length_squared()
				if dist_sq >= min_dist * min_dist:
					continue
				if dist_sq < 0.01:
					push += Vector2.RIGHT.rotated(randf() * TAU)
				else:
					var dist: float = sqrt(dist_sq)
					push += offset * ((1.0 - dist / min_dist) / dist)
				found += 1
				if found >= MAX_NEIGHBORS:
					return push
	return push


func _cell_index(pos: Vector2) -> int:
	var x: int = clampi(floori((pos.x - _origin.x) / cell_size), 0, _cols - 1)
	var y: int = clampi(floori((pos.y - _origin.y) / cell_size), 0, _rows - 1)
	return y * _cols + x
