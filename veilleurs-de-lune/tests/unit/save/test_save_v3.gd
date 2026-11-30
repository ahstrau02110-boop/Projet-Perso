extends GutTest
## Sauvegarde v3 (P4) : migration v2 → v3 et état neuf.


func test_nouveau_joueur_commence_l_onboarding() -> void:
	var s := SaveSchema.default_state({}, 1, {}, [])
	assert_eq(s["onboarding"], {"step": 0, "done": false, "granted": []})
	assert_eq(s["tower"]["floor"], 0)


func test_v2_veteran_saute_le_tutoriel() -> void:
	var v2 := {"campaign": {"cleared": ["ch1_s01", "ch1_s02"], "chapter": "ch1"}, "inventory": {"materials": {}, "equipment": []}}
	var out := M0002.migrate(v2)
	assert_true(out["onboarding"]["done"])
	assert_eq(out["inventory"]["materials"]["scroll_beginner"], 10, "garde l'accès à l'invocation garantie")


func test_v2_debutant_fait_le_tutoriel() -> void:
	var out := M0002.migrate({"campaign": {"cleared": []}})
	assert_false(out["onboarding"]["done"])


func test_chaine_v1_a_v3() -> void:
	var m := SaveMigrator.new(SaveSchema.VERSION, SaveSchema.registry())
	var r := m.migrate({"currencies": {"gold": 5}, "meta": {"last_seen": 10}}, 1)
	assert_true(r["ok"])
	assert_eq(r["to"], 3)
	assert_true(r["data"].has("onboarding"))
