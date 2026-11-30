extends Node
## Autoload audio : bus Music/SFX, pool de lecteurs SFX, fondu musical.
## Les sons sont référencés par ID (data/config/audio.json, P1+). ID inconnu = avertissement
## unique puis silence : l'audio ne bloque jamais le jeu.

const SFX_POOL_SIZE := 12
const AUDIO_TABLE := "res://data/config/audio.json"

var _sfx_players: Array[AudioStreamPlayer] = []
var _music: AudioStreamPlayer
var _table: Dictionary = {}
var _warned: Dictionary = {}
var _next := 0


func _ready() -> void:
	_ensure_bus("Music")
	_ensure_bus("SFX")
	_music = AudioStreamPlayer.new()
	_music.bus = "Music"
	add_child(_music)
	for i in SFX_POOL_SIZE:
		var p := AudioStreamPlayer.new()
		p.bus = "SFX"
		add_child(p)
		_sfx_players.append(p)
	if FileAccess.file_exists(AUDIO_TABLE):
		var errs: PackedStringArray = []
		var t: Variant = JsonUtil.read_json(AUDIO_TABLE, errs)
		if t is Dictionary:
			_table = t.get("sounds", {})
	EventBus.settings_changed.connect(_apply_settings)


func play_sfx(id: String, pitch_jitter: float = 0.0) -> void:
	var stream := _stream(id)
	if stream == null:
		return
	var p := _sfx_players[_next]
	_next = (_next + 1) % SFX_POOL_SIZE
	p.stream = stream
	p.pitch_scale = 1.0 + randf_range(-pitch_jitter, pitch_jitter)
	p.play()


func play_music(id: String, fade_s: float = 1.0) -> void:
	var stream := _stream(id)
	if stream == null:
		return
	var tw := create_tween()
	tw.tween_property(_music, "volume_db", -40.0, fade_s * 0.5)
	if _music.stream == stream and _music.playing:
		return
	# boucle : propriété propre à chaque format importé
	if stream is AudioStreamOggVorbis:
		(stream as AudioStreamOggVorbis).loop = true
	elif stream is AudioStreamWAV:
		(stream as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD
	tw.tween_callback(func() -> void:
		_music.stream = stream
		_music.play())
	tw.tween_property(_music, "volume_db", 0.0, fade_s * 0.5)


func set_bus_volume(bus: String, permille: int) -> void:
	var idx := AudioServer.get_bus_index(bus)
	if idx >= 0:
		AudioServer.set_bus_volume_db(idx, linear_to_db(maxf(permille / 1000.0, 0.0001)))


func _apply_settings(settings: Dictionary) -> void:
	set_bus_volume("Music", int(settings.get("music_volume", 800)))
	set_bus_volume("SFX", int(settings.get("sfx_volume", 1000)))


## Chemin final, ou son PLACEHOLDER_ voisin tant que l'asset final manque.
static func resolve(path: String) -> String:
	if path == "" or ResourceLoader.exists(path):
		return path
	var ph := path.get_base_dir().path_join("PLACEHOLDER_" + path.get_file())
	return ph if ResourceLoader.exists(ph) else ""


func _stream(id: String) -> AudioStream:
	var path := resolve(String(_table.get(id, "")))
	if path == "":
		if not _warned.has(id):
			_warned[id] = true
			push_warning("AudioService : son '%s' non disponible" % id)
		return null
	return load(path) as AudioStream


func _ensure_bus(bus_name: String) -> void:
	if AudioServer.get_bus_index(bus_name) == -1:
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, bus_name)
		AudioServer.set_bus_send(AudioServer.bus_count - 1, "Master")
