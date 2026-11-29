class_name MemoryAnalytics
extends IAnalytics
## Stub : garde les N derniers événements en mémoire (inspectables en debug/tests).

const MAX_EVENTS := 500

var events: Array[Dictionary] = []
var user_properties: Dictionary = {}
var echo := false


func log_event(event_name: String, params: Dictionary = {}) -> void:
	events.append({"name": event_name, "params": params, "t": Time.get_ticks_msec()})
	if events.size() > MAX_EVENTS:
		events.pop_front()
	if echo:
		print("[analytics] ", event_name, " ", params)


func set_user_property(key: String, value: Variant) -> void:
	user_properties[key] = value
