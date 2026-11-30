extends GutTest
## Invocation tirée par le serveur : coût débité localement, résultats et pity du serveur.

var d: DataLoader


func before_all() -> void:
	d = StateFixture.data()


func _server(heroes: Array, pity: Dictionary, pulls: int) -> Dictionary:
	var res: Array = []
	for h in heroes:
		res.append({"rarity": d.heroes[h].rarity, "hero": h, "featured": false, "lost_5050": false, "pity": 1})
	return {"results": res, "pity": pity, "banner_pulls": pulls}


func test_resultats_du_serveur_appliques() -> void:
	var gs := StateFixture.fresh()
	gs.currencies()["gems"] = 300
	var g := GachaService.new(d)
	assert_eq(g.payment(gs, "standard", 1), "gems")
	var r := g.apply_server(gs, "standard", 1, _server(["neree"], {"since_legendary": 0, "since_epic": 0, "guaranteed": false}, 1))
	assert_eq(r["error"], GachaService.Err.OK)
	assert_true(gs.has_hero("neree"))
	assert_eq(gs.balance("gems"), 0)
	assert_eq(g.pity(gs, "standard")["since_legendary"], 0)
	assert_eq(QuestTracker.stat(gs, "summon"), 1)


func test_doublon_du_serveur_en_fragments() -> void:
	var gs := StateFixture.fresh()
	Wallet.new(gs).add({"scroll_standard": 1})
	var g := GachaService.new(d)
	assert_eq(g.payment(gs, "standard", 1), "scroll")
	var r := g.apply_server(gs, "standard", 1, _server(["orme"], {"since_legendary": 5, "since_epic": 2, "guaranteed": false}, 7))
	assert_false(r["results"][0]["new"])
	assert_eq(gs.balance("shard_orme"), 20)
	assert_eq(g.pity(gs, "standard")["since_legendary"], 5, "pity resynchronisé sur le serveur")
	assert_eq(g.banner_pulls(gs, "standard"), 7)


func test_refus_sans_debit() -> void:
	var gs := StateFixture.fresh()
	var g := GachaService.new(d)
	var r := g.apply_server(gs, "standard", 10, _server(["orme"], {}, 1))
	assert_eq(r["error"], GachaService.Err.NOT_ENOUGH)
	assert_false(gs.has_hero("brann"))
