class_name SaveStore
extends RefCounted
## Écriture atomique sur disque : <fichier>.tmp -> rename, avec copie de secours .bak.
## Un crash pendant l'écriture laisse toujours un fichier lisible (principal ou .bak).

var path: String


func _init(file_path: String) -> void:
	path = file_path


func write(bytes: PackedByteArray) -> Error:
	var dir := path.get_base_dir()
	if not DirAccess.dir_exists_absolute(dir):
		var e := DirAccess.make_dir_recursive_absolute(dir)
		if e != OK:
			return e
	var tmp := path + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_buffer(bytes)
	f.flush()
	var werr := f.get_error()
	f.close()
	if werr != OK:
		return werr
	# vérification de relecture avant de remplacer le fichier principal
	if FileAccess.get_file_as_bytes(tmp) != bytes:
		return ERR_FILE_CORRUPT
	if FileAccess.file_exists(path):
		var bak := path + ".bak"
		if FileAccess.file_exists(bak):
			DirAccess.remove_absolute(bak)
		var rerr := DirAccess.rename_absolute(path, bak)
		if rerr != OK:
			return rerr
	return DirAccess.rename_absolute(tmp, path)


func read_main() -> PackedByteArray:
	return _read(path)


func read_backup() -> PackedByteArray:
	return _read(path + ".bak")


func exists() -> bool:
	return FileAccess.file_exists(path) or FileAccess.file_exists(path + ".bak")


func delete_all() -> void:
	for p: String in [path, path + ".bak", path + ".tmp"]:
		if FileAccess.file_exists(p):
			DirAccess.remove_absolute(p)


static func _read(p: String) -> PackedByteArray:
	if not FileAccess.file_exists(p):
		return PackedByteArray()
	return FileAccess.get_file_as_bytes(p)
