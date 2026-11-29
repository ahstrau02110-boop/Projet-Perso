class_name DataFixture
extends RefCounted
## Copie la fixture valide dans user:// puis permet d'y injecter des modifications
## (fichier ajouté, champ modifié, fichier supprimé) pour tester chaque erreur.

const SRC := "res://tests/fixtures/data_valid"
const SCHEMAS := "res://data/schemas"

var root: String


func _init(case_name: String) -> void:
	root = "user://test_data/" + case_name
	_rmdir(root)
	_copy_dir(SRC, root)


func loader() -> DataLoader:
	return DataLoader.new(root, SCHEMAS)


func read(rel: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(root.path_join(rel)))


func write(rel: String, data: Variant) -> void:
	var path := root.path_join(rel)
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(data if data is String else JSON.stringify(data, "  "))
	f.close()


## Applique `patch` (Callable(Dictionary) -> void) au JSON `rel`.
func patch(rel: String, fn: Callable) -> void:
	var d := read(rel)
	fn.call(d)
	write(rel, d)


func remove(rel: String) -> void:
	DirAccess.remove_absolute(root.path_join(rel))


func cleanup() -> void:
	_rmdir(root)


static func _copy_dir(src: String, dst: String) -> void:
	DirAccess.make_dir_recursive_absolute(dst)
	var d := DirAccess.open(src)
	for f in d.get_files():
		if f.ends_with(".import") or f.ends_with(".uid"):
			continue
		var bytes := FileAccess.get_file_as_bytes(src.path_join(f))
		var out := FileAccess.open(dst.path_join(f), FileAccess.WRITE)
		out.store_buffer(bytes)
		out.close()
	for sub in d.get_directories():
		_copy_dir(src.path_join(sub), dst.path_join(sub))


static func _rmdir(path: String) -> void:
	var d := DirAccess.open(path)
	if d == null:
		return
	for f in d.get_files():
		d.remove(f)
	for sub in d.get_directories():
		_rmdir(path.path_join(sub))
	DirAccess.remove_absolute(path)
