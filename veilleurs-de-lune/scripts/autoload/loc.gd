extends Node
## Localisation : charge data/localization/strings.csv (key,fr,en) à l'exécution.
## Lecture directe du CSV (pas l'import Godot) pour que les tests et la validation
## partagent exactement la même source.

const CSV_PATH := "res://data/localization/strings.csv"
const SUPPORTED: PackedStringArray = ["fr", "en"]

var _translations: Dictionary = {}  # locale -> Translation
var keys: PackedStringArray = []


func _ready() -> void:
	load_csv(CSV_PATH)
	var sys_locale := OS.get_locale_language()
	set_locale(sys_locale if sys_locale in SUPPORTED else "fr")


## Charge le CSV ; retourne la liste des erreurs (vide si OK).
func load_csv(path: String) -> PackedStringArray:
	var errors: PackedStringArray = []
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		errors.append("Loc: impossible d'ouvrir %s" % path)
		push_error(errors[0])
		return errors
	var header := f.get_csv_line()
	if header.size() < 2 or header[0] != "key":
		errors.append("Loc: en-tête invalide (attendu key,fr,en)")
		return errors
	for tr in _translations.values():
		TranslationServer.remove_translation(tr)
	_translations.clear()
	keys.clear()
	for i in range(1, header.size()):
		var t := Translation.new()
		t.locale = header[i]
		_translations[header[i]] = t
	var line_no := 1
	while not f.eof_reached():
		var row := f.get_csv_line()
		line_no += 1
		if row.size() == 1 and row[0].strip_edges() == "":
			continue
		if row.size() != header.size():
			errors.append("Loc: ligne %d : %d colonnes au lieu de %d" % [line_no, row.size(), header.size()])
			continue
		var key := row[0]
		if key in keys:
			errors.append("Loc: clé dupliquée '%s' (ligne %d)" % [key, line_no])
		keys.append(key)
		for i in range(1, header.size()):
			if row[i].strip_edges() == "":
				errors.append("Loc: traduction %s manquante pour '%s'" % [header[i], key])
			(_translations[header[i]] as Translation).add_message(key, row[i].c_unescape())
	for tr in _translations.values():
		TranslationServer.add_translation(tr)
	for e in errors:
		push_warning(e)
	return errors


func has_key(key: String) -> bool:
	return key in keys


func set_locale(locale: String) -> void:
	TranslationServer.set_locale(locale)
	EventBus.locale_changed.emit(locale)


func get_locale() -> String:
	return TranslationServer.get_locale()
