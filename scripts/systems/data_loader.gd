class_name DataLoader
## Charge toutes les Resources d'un dossier : ajouter un .tres suffit à ajouter du contenu.


static func load_all(dir_path: String) -> Array[Resource]:
	var result: Array[Resource] = []
	var dir: DirAccess = DirAccess.open(dir_path)
	if dir == null:
		push_error("DataLoader : dossier introuvable %s" % dir_path)
		return result
	var names: PackedStringArray = []
	for file_name: String in dir.get_files():
		# En build exporté, les .tres deviennent des .remap.
		var clean: String = file_name.trim_suffix(".remap")
		if (clean.ends_with(".tres") or clean.ends_with(".res")) and not names.has(clean):
			names.append(clean)
	names.sort()
	for res_name: String in names:
		var res: Resource = load(dir_path.path_join(res_name))
		if res != null:
			result.append(res)
	return result
