class_name IAnalytics
extends RefCounted
## Interface d'analytique. Noms d'événements en snake_case, paramètres scalaires.


func log_event(_event_name: String, _params: Dictionary = {}) -> void:
	pass


func set_user_property(_key: String, _value: Variant) -> void:
	pass
