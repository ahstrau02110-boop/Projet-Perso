extends SceneTree
## Validation du contenu (CI) :
##   godot --headless --path . -s tools/validate_data.gd [-- --strict]
## Code de sortie 0 = OK, 1 = erreurs. --strict : les assets manquants (ni final
## ni placeholder) deviennent des erreurs.


func _init() -> void:
	var strict := "--strict" in OS.get_cmdline_user_args()
	var loader := DataLoader.new("res://data")
	var ok := loader.load_all()
	var rep := loader.report()
	print("== Validation des données ==")
	for type in rep["counts"]:
		print("  %-8s %d" % [type, rep["counts"][type]])
	print("  clés loc  %d" % rep["loc_keys"])
	var a: Dictionary = rep["assets"]
	print("  assets    final %d · placeholder %d · manquant %d" % [a.get("final", 0), a.get("placeholder", 0), a.get("missing", 0)])
	if strict and loader.asset_registry:
		for id in loader.asset_registry.ids():
			if loader.asset_registry.status(id) == "missing":
				loader.errors.append("asset %s : ni fichier final ni PLACEHOLDER_ (%s)" % [id, loader.asset_registry.entries[id]["path"]])
	for w in loader.warnings:
		print("  [avert.] ", w)
	for e in loader.errors:
		printerr("  [ERREUR] ", e)
	ok = loader.errors.is_empty()
	print("== %s ==" % ("OK" if ok else "%d erreur(s)" % loader.errors.size()))
	quit(0 if ok else 1)
