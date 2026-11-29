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
	if _args.has("tab"):
		main.nav.select(int(_args["tab"]))
	if _args.has("popup"):
		SettingsPopup.open(main)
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
