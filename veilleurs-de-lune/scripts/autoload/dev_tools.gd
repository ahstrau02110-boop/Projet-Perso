extends Node
## Outils de développement, inactifs sauf argument explicite (builds debug uniquement).
## Capture automatisée :
##   godot --path . -- --capture=shot.png [--wait=1.5] [--tab=2] [--popup] [--locale=en] [--notch=120]
## Profilage : -- --fps  (affiche les FPS moyens toutes les 2 s dans la console)

var _args := {}
var _fps_acc := 0.0
var _fps_frames := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	if not OS.is_debug_build():
		set_process(false)
		return
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		_args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	set_process(_args.has("fps"))
	if _args.has("fresh"):
		# sauvegarde jetable : nouveau joueur (onboarding) sans toucher la sauvegarde de dev
		SaveService.save_path = "user://save/capture_fresh.vdls"
		for ext in ["", ".bak", ".tmp"]:
			DirAccess.remove_absolute(SaveService.save_path + ext)
	if _args.has("capture"):
		_capture()


func _process(delta: float) -> void:
	_fps_acc += delta
	_fps_frames += 1
	if _fps_acc >= 2.0:
		print("[fps] %.1f" % (_fps_frames / _fps_acc))
		_fps_acc = 0.0
		_fps_frames = 0


func _capture() -> void:
	if _args.has("give"):
		_give_after_boot()
	if _args.has("progress") or _args.has("step"):
		await _progress_after_boot()
	if _args.has("battle"):
		await _capture_battle()
		return
	# attendre l'écran principal (boot ~1 s)
	while get_tree().current_scene == null or get_tree().current_scene.name != "Main":
		await get_tree().process_frame
	await get_tree().create_timer(0.4).timeout
	var main := get_tree().current_scene
	if _args.has("locale"):
		Loc.set_locale(_args["locale"])
	if _args.has("notch"):
		for sa in main.find_children("*", "SafeArea", true, false):
			sa.simulate_top_px = int(_args["notch"])
			sa.simulate_bottom_px = int(_args["notch"]) / 2
			sa._update()
	if _args.has("text"):
		SaveService.set_setting("text_scale", int(_args["text"]))
	if _args.has("tab"):
		main.nav.select(int(_args["tab"]))
	if _args.has("popup"):
		SettingsPopup.open(main, String(_args.get("settings_tab", "general")))
	if _args.has("name"):
		await BackendService.set_display_name(_args["name"])
	if _args.has("guild"):
		await BackendService.call_api("POST", "/v1/guilds", {"name": _args["guild"], "description": "Veilleurs du Vermandois"})
		await BackendService.call_api("POST", "/v1/guilds/%s/chat" % (await BackendService.call_api("GET", "/v1/guilds/mine"))["guild"]["id"], {"text": "Bonsoir la veille !"})
	if _args.has("name") or _args.has("guild"):
		for gsc in main.find_children("*", "GuildScreen", true, false):
			gsc.reload()
	if _args.has("mode"):
		main.open_mode(_args["mode"])
	if _args.has("summon") or _args.has("rates") or _args.has("team"):
		await get_tree().create_timer(0.4).timeout
		var scr: Node = main.find_children("*", "SummonScreen", true, false)[0] if not main.find_children("*", "SummonScreen", true, false).is_empty() else null
		if _args.has("summon") and scr:
			Wallet.new(SaveService.game()).add({"gems": 30000})
			scr._summon(int(_args["summon"]))
		if _args.has("rates") and scr:
			RatesPopup.open(scr, scr.banner_id)
		if _args.has("team"):
			FormationEditor.open(main)
	if _args.has("hero"):
		await get_tree().create_timer(0.4).timeout
		var d := HeroDetail.new()
		d.hero_id = _args["hero"]
		main.add_child(d)
		if _args.has("equip"):
			await get_tree().create_timer(0.4).timeout
			EquipPopup.open(d, _args["hero"], _args["equip"])
	await get_tree().create_timer(float(_args.get("wait", "1.5"))).timeout
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png(_args["capture"])
	print("capture : ", _args["capture"], " ", img.get_size())
	get_tree().quit()


## Capture en combat : -- --capture=x.png --battle=ch1_s10 --at=6 [--speed=1]
func _capture_battle() -> void:
	while get_tree().current_scene == null or get_tree().current_scene.name != "Main":
		await get_tree().process_frame
	Session.start_stage(_args["battle"])
	while get_tree().current_scene == null or get_tree().current_scene.name != "Battle":
		await get_tree().process_frame
	var scene := get_tree().current_scene
	if _args.has("speed"):
		for i in int(_args["speed"]) - 1:
			scene._cycle_speed()
	if _args.has("locale"):
		Loc.set_locale(_args["locale"])
	await get_tree().create_timer(float(_args.get("at", "5")), true, false, true).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_args["capture"])
	print("capture : ", _args["capture"])
	get_tree().quit()


## Démo : ressources + quelques pièces pour illustrer les écrans (build debug uniquement).
func _give_after_boot() -> void:
	while not SaveService.is_ready():
		await get_tree().process_frame
	var gs := SaveService.game()
	Wallet.new(gs).add({"gold": 50000, "hero_xp": 50000, "rune_dust": 500, "shard_orme": 25, "star_tear": 12})
	var eq := EquipmentSystem.new(GameData.loader)
	for id in ["eq_ecorce_weapon_rare", "eq_ecorce_armor_epic", "eq_veille_weapon_legendary", "eq_ecorce_helm_common", "eq_ecorce_armor_rare"]:
		eq.create(gs, id, 3)
	eq.equip(gs, "orme", int(gs.equipment_list()[1]["uid"]))
	eq.equip(gs, "orme", int(gs.equipment_list()[3]["uid"]))
	gs.hero("orme")["level"] = 12
	SaveService.commit()


## Démo : `--progress=N` marque les N premières étapes terminées (sans récompense) et
## clôt l'onboarding ; `--step=K` place l'onboarding à l'étape K.
func _progress_after_boot() -> void:
	while not SaveService.is_ready():
		await get_tree().process_frame
	var gs := SaveService.game()
	var camp := CampaignProgress.new(GameData.loader)
	var all := camp.all_stages()
	for i in mini(int(_args.get("progress", "0")), all.size()):
		if not (all[i] in gs.cleared()):
			gs.cleared().append(all[i])
	var o := OnboardingFlow.ostate(gs)
	if _args.has("step"):
		o["step"] = int(_args["step"])
		o["done"] = false
	elif _args.has("progress"):
		o["done"] = true
	if _args.has("floor"):
		TowerService.tstate(gs)["floor"] = int(_args["floor"])
	SaveService.commit()
