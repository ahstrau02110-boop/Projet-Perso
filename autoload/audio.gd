extends Node
## Lecture centralisée des sons. Musiques et réglages de volume en Phase 6.

const VOICES: int = 8

var _players: Array[AudioStreamPlayer] = []
var _next: int = 0
## Mode headless (tests, pilote audio factice) : on ne joue rien, sinon un son encore en lecture
## reste chargé à la fermeture et Godot signale une fuite.
var _muted: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_muted = DisplayServer.get_name() == "headless"
	for i: int in VOICES:
		var player: AudioStreamPlayer = AudioStreamPlayer.new()
		add_child(player)
		_players.append(player)


## Joue un son ponctuel (sans effet si `stream` est nul).
func play(stream: AudioStream, volume_db: float = 0.0) -> void:
	if stream == null or _muted:
		return
	var player: AudioStreamPlayer = _players[_next]
	_next = (_next + 1) % VOICES
	player.stream = stream
	player.volume_db = volume_db
	player.play()

