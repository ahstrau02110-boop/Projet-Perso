extends GutTest
## Cycle complet : création, sérialisation, écriture atomique, secours, corruption.

const DIR := "user://test_save"
const PATH := DIR + "/profile.vdls"


func before_each() -> void:
	_clean()


func after_all() -> void:
	_clean()


func _clean() -> void:
	var d := DirAccess.open(DIR)
	if d:
		for f in d.get_files():
			d.remove(f)


func _defaults() -> Dictionary:
	return SaveSchema.default_state({"currencies": {"gold": 1000, "gems": 300, "energy": 60}}, 1700000000)


func _mgr(version: int = SaveSchema.VERSION, reg: Dictionary = {}) -> SaveManager:
	return SaveManager.new(PATH, "k", version, reg)


func test_creation_puis_relecture() -> void:
	var m := _mgr()
	assert_eq(m.load_or_create(_defaults), SaveManager.LoadOutcome.CREATED)
	m.data["currencies"]["gems"] = 4242
	m.data["settings"]["gyro"] = false
	assert_eq(m.save(), OK)
	var m2 := _mgr()
	assert_eq(m2.load_or_create(_defaults), SaveManager.LoadOutcome.LOADED)
	assert_eq(m2.data["currencies"]["gems"], 4242)
	assert_eq(m2.data["settings"]["gyro"], false)
	assert_eq(m2.data["profile"]["player_id"], m.data["profile"]["player_id"])


func test_etat_par_defaut_coherent() -> void:
	var d := _defaults()
	assert_eq(d["currencies"], {"gold": 1000, "gems": 300, "energy": 60, "hero_xp": 0})
	assert_eq(d["profile"]["player_id"].length(), 24)
	assert_true(d["settings"].has("gyro"))


func test_backup_cree_a_la_deuxieme_ecriture() -> void:
	var m := _mgr()
	m.load_or_create(_defaults)
	m.save()
	assert_false(FileAccess.file_exists(PATH + ".bak"))
	m.save()
	assert_true(FileAccess.file_exists(PATH + ".bak"))
	assert_false(FileAccess.file_exists(PATH + ".tmp"), "pas de .tmp résiduel")


func test_principal_corrompu_restaure_backup() -> void:
	var m := _mgr()
	m.load_or_create(_defaults)
	m.data["currencies"]["gold"] = 1
	m.save()
	m.data["currencies"]["gold"] = 2
	m.save()
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	f.store_string("corrompu")
	f.close()
	var m2 := _mgr()
	assert_eq(m2.load_or_create(_defaults), SaveManager.LoadOutcome.RESTORED_BACKUP)
	assert_eq(m2.data["currencies"]["gold"], 1, "valeur de la sauvegarde précédente")


func test_tout_corrompu_nouvelle_partie_et_quarantaine() -> void:
	for p in [PATH, PATH + ".bak"]:
		var f := FileAccess.open(p, FileAccess.WRITE)
		f.store_string("xx")
		f.close()
	var m := _mgr()
	assert_eq(m.load_or_create(_defaults), SaveManager.LoadOutcome.RESET_CORRUPT)
	assert_true(FileAccess.file_exists(PATH + ".corrupt"))
	assert_eq(m.data["currencies"]["gold"], 1000)


func test_tmp_orphelin_ignore() -> void:
	var m := _mgr()
	m.load_or_create(_defaults)
	m.data["currencies"]["gold"] = 77
	m.save()
	# crash simulé pendant une écriture suivante : seul le .tmp existe en plus
	var f := FileAccess.open(PATH + ".tmp", FileAccess.WRITE)
	f.store_string("partiel")
	f.close()
	var m2 := _mgr()
	assert_eq(m2.load_or_create(_defaults), SaveManager.LoadOutcome.LOADED)
	assert_eq(m2.data["currencies"]["gold"], 77)


func test_migration_au_chargement() -> void:
	var m := _mgr(1)
	m.load_or_create(_defaults)
	m.data["currencies"]["gold"] = 10
	m.save()
	var reg := {1: func(d: Dictionary) -> Dictionary:
		d["currencies"]["gold"] *= 100
		return d}
	var m2 := _mgr(2, reg)
	assert_eq(m2.load_or_create(_defaults), SaveManager.LoadOutcome.LOADED)
	assert_eq(m2.data["currencies"]["gold"], 1000)
	m2.save()
	var m3 := _mgr(2, reg)
	m3.load_or_create(_defaults)
	assert_eq(m3.data["currencies"]["gold"], 1000, "pas de double migration")


func test_sauvegarde_future_jamais_ecrasee() -> void:
	var m := _mgr(5)
	m.load_or_create(_defaults)
	m.save()
	var before := FileAccess.get_file_as_bytes(PATH)
	var old := _mgr(1)
	assert_eq(old.load_or_create(_defaults), SaveManager.LoadOutcome.REFUSED_FUTURE)
	assert_eq(old.save(), ERR_UNAUTHORIZED)
	assert_eq(FileAccess.get_file_as_bytes(PATH), before)


func test_nouveaux_champs_completes() -> void:
	var m := _mgr()
	m.load_or_create(_defaults)
	m.data["settings"].erase("haptics")
	m.save()
	var m2 := _mgr()
	m2.load_or_create(_defaults)
	assert_true(m2.data["settings"]["haptics"], "champ ajouté depuis les défauts")
