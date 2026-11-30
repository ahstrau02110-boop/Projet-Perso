extends GutTest
## 1 000 000 de tirages : les fréquences observées collent aux taux exacts (GachaMath).

const N := 1_000_000


func _run(banner_id: String) -> Dictionary:
	var b: Dictionary = StateFixture.data().banners[banner_id]
	var p := GachaEngine.new_pity()
	var rng := RandomNumberGenerator.new()
	rng.seed = 20261130
	var counts := {"legendary": 0, "epic": 0, "rare": 0, "common": 0}
	var featured := 0
	var max_gap := 0
	var gap := 0
	for i in N:
		var r := GachaEngine.pull(p, b, rng)
		counts[r["rarity"]] += 1
		gap += 1
		if r["rarity"] == "legendary":
			max_gap = maxi(max_gap, gap)
			gap = 0
			if r["featured"]:
				featured += 1
	return {"counts": counts, "featured": featured, "max_gap": max_gap, "banner": b}


func test_un_million_banniere_vedette() -> void:
	var t0 := Time.get_ticks_msec()
	var r := _run("featured_neree")
	var exact := GachaMath.consolidated(r["banner"])
	for k in ["legendary", "epic", "rare", "common"]:
		var obs := float(r["counts"][k]) / N
		# tolérance ≈ 5 écarts-types d'une binomiale à 10⁶ tirages
		var sigma: float = sqrt(exact[k] * (1.0 - exact[k]) / N)
		assert_almost_eq(obs, exact[k], 5.0 * sigma + 1e-4, "%s : observé %.5f, exact %.5f" % [k, obs, exact[k]])
	var share: float = float(r["featured"]) / r["counts"]["legendary"]
	assert_almost_eq(share, 2.0 / 3.0, 0.01, "vedette = 2/3 des légendaires")
	assert_lte(r["max_gap"], 80, "pity dur jamais dépassé")
	gut.p("1 000 000 tirages en %.1f s · légendaire %.3f %% (base 2 %%)" % [(Time.get_ticks_msec() - t0) / 1000.0, 100.0 * r["counts"]["legendary"] / N])
