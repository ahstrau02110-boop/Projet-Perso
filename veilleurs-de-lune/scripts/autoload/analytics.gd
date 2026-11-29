extends Node
## Autoload : façade analytique. Stub mémoire par défaut.

var impl: IAnalytics = MemoryAnalytics.new()


func _ready() -> void:
	if impl is MemoryAnalytics:
		(impl as MemoryAnalytics).echo = OS.is_debug_build() and not DisplayServer.get_name() == "headless"


func use(implementation: IAnalytics) -> void:
	impl = implementation


func log_event(event_name: String, params: Dictionary = {}) -> void:
	impl.log_event(event_name, params)


func set_user_property(key: String, value: Variant) -> void:
	impl.set_user_property(key, value)
