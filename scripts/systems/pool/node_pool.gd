class_name NodePool
extends Node2D
## Pool d'instances Node2D. Un objet libéré est caché et retiré du traitement/de la physique
## (process_mode DISABLED + disable_mode REMOVE des CollisionObject2D), jamais libéré.
## Les changements de process_mode sont différés : sûrs depuis un callback physique.

@export var pool_id: StringName
@export var scene: PackedScene
@export var prewarm: int = 32
## Libère toutes les instances à la fin de chaque vague (ennemis, projectiles).
@export var clear_on_wave_end: bool = false

## Instances en jeu. Ordre non garanti (retrait par échange avec le dernier).
var active: Array[Node2D] = []
var _free: Array[Node2D] = []

const META_POOL: StringName = &"pool"
const META_INDEX: StringName = &"pool_index"


func _ready() -> void:
	PoolRegistry.register(pool_id, self)
	for _i: int in prewarm:
		_free.append(_create())
	if clear_on_wave_end:
		Events.wave_ended.connect(func(_plan: WavePlan) -> void: release_all())


func _exit_tree() -> void:
	PoolRegistry.unregister(pool_id, self)


func acquire() -> Node2D:
	var node: Node2D
	if _free.is_empty():
		node = _create()
	else:
		node = _free.pop_back()
	node.set_meta(META_INDEX, active.size())
	active.append(node)
	node.visible = true
	node.set_deferred(&"process_mode", Node.PROCESS_MODE_INHERIT)
	return node


func release(node: Node2D) -> void:
	var index: int = node.get_meta(META_INDEX, -1)
	if index < 0:
		return
	var last: Node2D = active.pop_back()
	if last != node:
		active[index] = last
		last.set_meta(META_INDEX, index)
	node.set_meta(META_INDEX, -1)
	node.visible = false
	node.set_deferred(&"process_mode", Node.PROCESS_MODE_DISABLED)
	_free.append(node)


func release_all() -> void:
	while not active.is_empty():
		var last: Node2D = active.back()
		release(last)


func free_count() -> int:
	return _free.size()


static func is_in_use(node: Node2D) -> bool:
	var index: int = node.get_meta(META_INDEX, -1)
	return index >= 0


static func release_node(node: Node2D) -> void:
	var pool: NodePool = node.get_meta(META_POOL, null)
	if pool != null:
		pool.release(node)


func _create() -> Node2D:
	var node: Node2D = scene.instantiate()
	node.set_meta(META_POOL, self)
	node.set_meta(META_INDEX, -1)
	node.visible = false
	node.process_mode = Node.PROCESS_MODE_DISABLED
	add_child(node)
	return node
