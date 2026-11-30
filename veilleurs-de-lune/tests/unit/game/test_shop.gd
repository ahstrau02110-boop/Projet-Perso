extends GutTest
## Boutique : rotation du marché, achats atomiques, rafraîchissements, packs, pubs.

const T := 1_700_006_400
var d: DataLoader
var shop: ShopService
var gs: GameState


func before_all() -> void:
	d = StateFixture.data()
	shop = ShopService.new(d)


func before_each() -> void:
	gs = StateFixture.fresh(1_000_000)
	gs.currencies()["gems"] = 10000


func _ids(offers: Array[Dictionary]) -> Array:
	return offers.map(func(o: Dictionary) -> String: return o["id"])


func test_rotation_stable_dans_la_journee() -> void:
	var a := _ids(shop.market(gs, T))
	assert_eq(a.size(), 6)
	assert_eq(_ids(shop.market(gs, T + 3600)), a)
	var uniq := {}
	for id in a:
		uniq[id] = true
	assert_eq(uniq.size(), 6, "pas de doublon")
	var changed := false
	for day in range(1, 6):
		if _ids(shop.market(gs, T + day * 86400)) != a:
			changed = true
	assert_true(changed, "la rotation change d'un jour à l'autre")


func test_achat_atomique_et_unique() -> void:
	var offers := shop.market(gs, T)
	var o: Dictionary = offers[0]
	var cur: String = o["price"].keys()[0]
	var before := gs.balance(cur)
	assert_eq(shop.buy_market(gs, 0, T)["error"], ShopService.Err.OK)
	assert_eq(gs.balance(cur), before - int(o["price"][cur]))
	assert_eq(shop.buy_market(gs, 0, T)["error"], ShopService.Err.SOLD_OUT)
	var poor := StateFixture.fresh(0)
	var o2: Dictionary = shop.market(poor, T)[1]
	assert_eq(shop.buy_market(poor, 1, T)["error"], ShopService.Err.NOT_ENOUGH)
	assert_false(shop.is_bought(poor, 1, T))
	assert_eq(QuestTracker.stat(gs, "shop_buy"), 1)
	assert_true(o2.has("price"))


func test_rafraichissement_payant_et_limite() -> void:
	var before := _ids(shop.market(gs, T))
	shop.buy_market(gs, 0, T)
	assert_eq(shop.refresh_cost(gs, T), 20)
	assert_eq(shop.refresh_market(gs, T)["error"], ShopService.Err.OK)
	assert_eq(gs.balance("gems") <= 10000 - 20, true)
	assert_ne(_ids(shop.market(gs, T)), before)
	assert_false(shop.is_bought(gs, 0, T), "nouvelles offres achetables")
	shop.refresh_market(gs, T)
	shop.refresh_market(gs, T)
	assert_eq(shop.refresh_market(gs, T)["error"], ShopService.Err.LIMIT)
	assert_eq(shop.refreshes_left(gs, T + 86400), 3)


func test_pack_premier_achat_double_une_fois() -> void:
	var gems := gs.balance("gems")
	var r := shop.grant_pack(gs, "vdl.gems.330", "order-1", T)
	assert_eq(r["error"], ShopService.Err.OK)
	assert_eq(gs.balance("gems"), gems + 660, "premier achat doublé")
	shop.grant_pack(gs, "vdl.gems.330", "order-2", T)
	assert_eq(gs.balance("gems"), gems + 990)


func test_recu_jamais_honore_deux_fois() -> void:
	shop.grant_pack(gs, "vdl.gems.60", "order-x", T)
	var gems := gs.balance("gems")
	assert_eq(shop.grant_pack(gs, "vdl.gems.60", "order-x", T)["error"], ShopService.Err.SOLD_OUT)
	assert_eq(gs.balance("gems"), gems)
	assert_eq(shop.grant_pack(gs, "inconnu", "order-y", T)["error"], ShopService.Err.UNKNOWN)


func test_pack_de_bienvenue_conditionne_et_limite() -> void:
	assert_eq(shop.grant_pack(gs, "vdl.pack.starter", "o1", T)["error"], ShopService.Err.UNAVAILABLE)
	gs.cleared().append_array(["ch1_s01", "ch1_s02", "ch1_s03"])
	assert_eq(shop.grant_pack(gs, "vdl.pack.starter", "o2", T)["error"], ShopService.Err.OK)
	assert_eq(shop.grant_pack(gs, "vdl.pack.starter", "o3", T)["error"], ShopService.Err.UNAVAILABLE)


func test_offre_limitee_dans_le_temps() -> void:
	var p := shop.pack("vigil_week")
	assert_false(_ids(shop.visible_packs(gs, T)).has("vigil_week"))
	for i in range(1, 11):
		gs.cleared().append("ch1_s%02d" % i)
	assert_true(_ids(shop.visible_packs(gs, T)).has("vigil_week"), "apparaît à la fin du chapitre 1")
	assert_eq(shop.expires_at(gs, p), T + 72 * 3600)
	assert_true(shop.pack_available(gs, p, T + 71 * 3600))
	assert_false(shop.pack_available(gs, p, T + 72 * 3600), "expirée après 72 h")


func test_pubs_plafonnees() -> void:
	for i in 5:
		assert_eq(shop.grant_ad(gs, T)["error"], ShopService.Err.OK)
	assert_eq(shop.grant_ad(gs, T)["error"], ShopService.Err.LIMIT)
	assert_eq(shop.ads_left(gs, T + 86400), 5)


func test_magasin_simule() -> void:
	var store := MockStore.new()
	var a: Dictionary = store.purchase("vdl.gems.60")
	var b: Dictionary = store.purchase("vdl.gems.60")
	assert_true(a["ok"])
	assert_ne(a["order_id"], b["order_id"])
	store.fail_next = true
	assert_false(store.purchase("x")["ok"])
	assert_false(IStore.new().purchase("x")["ok"], "sans magasin : aucun achat")
