extends GutTest
## Bout en bout : client Godot (HttpBackend) contre le vrai serveur (server/).
## Lancé seulement si VDL_E2E_URL est défini (CI : serveur démarré avec VDL_GODOT et
## VDL_VERIFY=required, donc chaque combat est rejoué par le vérificateur).

var url := OS.get_environment("VDL_E2E_URL")
var api: HttpBackend
var d: DataLoader


func before_all() -> void:
	d = StateFixture.data()


func before_each() -> void:
	var host := Node.new()
	get_tree().root.add_child(host)
	autofree(host)
	api = HttpBackend.new(host, url)


func _login(tag: String) -> void:
	var dev := "e2e_%s_%d" % [tag, Time.get_ticks_usec()]
	var r: Dictionary = await api.authenticate(dev, "secret-" + dev)
	assert_true(r["ok"], "authentification")
	var n: Dictionary = await api.request("PUT", "/v1/profile", {"name": "%s%d" % [tag, randi() % 100000]})
	assert_true(n["ok"], "pseudo")


func test_arene_combat_verifie_par_le_serveur() -> void:
	if url == "":
		pending("VDL_E2E_URL non défini")
		return
	await _login("Arene")
	var gs := StateFixture.fresh()
	var team := TeamBuilder.team_from_state(d, gs)
	assert_true((await api.request("PUT", "/v1/arena/defense", {"team": team, "power": 1000}))["ok"])
	var op: Dictionary = await api.request("GET", "/v1/arena/opponents")
	assert_true(op["ok"])
	assert_gt((op["opponents"] as Array).size(), 0, "des adversaires (bots) sont proposés")
	var f: Dictionary = await api.request("POST", "/v1/arena/fight", {"opponent_id": op["opponents"][0]["id"], "team": team})
	assert_true(f["ok"], str(f))
	var sim := BattleSimulator.new(d, ArenaRules.battle_setup(f, team))
	while not sim.finished:
		sim.step()
		for u in sim.units:
			if u.team == BattleSimulator.TEAM_A and sim.auto_ult_wanted(u.uid):
				sim.queue_input(u.uid)
	var won := sim.winner == BattleSimulator.TEAM_A
	var r: Dictionary = await api.request("POST", "/v1/arena/result",
		{"ticket": f["ticket"], "won": won, "digest": sim.log.digest(), "inputs": sim.log.setup["inputs"]})
	assert_true(r["ok"], str(r))
	assert_true(r["verified"], "rejoué par le vérificateur du serveur")
	assert_eq(r["won"], won)
	# un résultat inversé est refusé
	var f2: Dictionary = await api.request("POST", "/v1/arena/fight", {"opponent_id": (await api.request("GET", "/v1/arena/opponents"))["opponents"][0]["id"], "team": team})
	var cheat: Dictionary = await api.request("POST", "/v1/arena/result", {"ticket": f2["ticket"], "won": true, "digest": "faux", "inputs": []})
	assert_false(cheat["ok"])
	assert_eq(cheat["error"], "result_mismatch")


func test_guilde_creation_discussion_presence() -> void:
	if url == "":
		pending("VDL_E2E_URL non défini")
		return
	await _login("Guilde")
	var g: Dictionary = await api.request("POST", "/v1/guilds", {"name": "E2E %d" % (randi() % 1000000), "description": "test"})
	assert_true(g["ok"], str(g))
	var gid: String = g["guild"]["id"]
	var c: Dictionary = await api.request("POST", "/v1/guilds/%s/chat" % gid, {"text": "Bonsoir !"})
	assert_true(c["ok"])
	assert_eq(String(c["messages"][-1]["text"]), "Bonsoir !")
	var ci: Dictionary = await api.request("POST", "/v1/guilds/%s/checkin" % gid)
	assert_true(ci["ok"])
	assert_gt(int(ci["rewards"]["gold"]), 0)
	assert_true((await api.request("POST", "/v1/guilds/%s/leave" % gid))["ok"])
