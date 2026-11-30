class_name SaveSchema
extends RefCounted
## Version courante de la sauvegarde, état par défaut et registre des migrations.
## Toute modification de structure : incrémenter VERSION + ajouter migrations/m_000N.gd.

const VERSION := 3

## Migrations réelles : from_version -> Callable.
static func registry() -> Dictionary:
	return {1: M0001.migrate, 2: M0002.migrate}


## `starters` : {hero_id: étoiles} ; `formation` : [{hero, slot}] (issus des données).
static func default_state(new_player: Dictionary, now_unix: int, starters: Dictionary = {}, formation: Array = []) -> Dictionary:
	var currencies: Dictionary = new_player.get("currencies", {"gold": 0, "gems": 0, "energy": 0}).duplicate()
	currencies.get_or_add("hero_xp", 0)
	var heroes := {}
	for id in starters:
		heroes[id] = {"level": 1, "stars": int(starters[id]), "awaken": 0,
			"equipment": {"weapon": 0, "armor": 0, "helm": 0, "accessory": 0}}
	return {
		"heroes": heroes,
		"inventory": {"materials": {}, "equipment": []},
		"next_uid": 1,
		"formation": formation.duplicate(true),
		"campaign": {"cleared": [], "chapter": "ch1"},
		"gacha": {"pity": {}, "history": [], "total_pulls": 0, "banner_pulls": {}},
		"onboarding": {"step": 0, "done": false, "granted": []},
		"quests": {},
		"tower": {"floor": 0},
		"dungeons": {},
		"shop": {},
		"afk": {"last_claim": now_unix, "quick_day": "", "quick_used": 0},
		"profile": {
			"player_id": _new_player_id(),
			"created_at": now_unix,
			"display_name": "",
		},
		"currencies": currencies,
		"settings": {
			"locale": "",
			"music_volume": 800,
			"sfx_volume": 1000,
			"gyro": true,
			"haptics": true,
			"text_scale": 100,
			"reduce_motion": false,
			"battery_saver": false,
		},
		"meta": {
			"last_seen": now_unix,
			"sessions": 0,
		},
	}


static func _new_player_id() -> String:
	var bytes := Crypto.new().generate_random_bytes(12)
	return bytes.hex_encode()
