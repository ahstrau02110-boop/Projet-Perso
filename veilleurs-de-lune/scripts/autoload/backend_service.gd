extends Node
## Autoload : point d'accès unique au backend. Implémentation remplaçable (P5).

var impl: IBackend = LocalBackend.new()


func use(implementation: IBackend) -> void:
	impl = implementation
