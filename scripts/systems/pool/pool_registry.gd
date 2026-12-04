class_name PoolRegistry
## Accès aux pools par identifiant, sans référence en dur vers la scène qui les possède.

const ENEMIES: StringName = &"enemies"
const PROJECTILES: StringName = &"projectiles"
const GEMS: StringName = &"gems"
const ENEMY_PROJECTILES: StringName = &"enemy_projectiles"

static var _pools: Dictionary = {}


static func register(id: StringName, pool: NodePool) -> void:
	_pools[id] = pool


static func unregister(id: StringName, pool: NodePool) -> void:
	if _pools.get(id) == pool:
		_pools.erase(id)


static func get_pool(id: StringName) -> NodePool:
	var pool: NodePool = _pools.get(id)
	return pool
