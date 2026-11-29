class_name M0001
extends RefCounted
## Sauvegarde v1 → v2 (P2) : ajout de l'essence lunaire et du point de départ AFK.
## Les héros, l'inventaire, la formation et la campagne absents sont complétés par
## l'état par défaut (SaveManager.deep_merge_defaults) : l'équipe de départ apparaît.


static func migrate(data: Dictionary) -> Dictionary:
	var cur: Dictionary = data.get_or_add("currencies", {})
	cur.get_or_add("hero_xp", 0)
	# le coffre AFK commence à la dernière connexion v1 (pas de gain rétroactif depuis la création)
	var last_seen := int(data.get("meta", {}).get("last_seen", 0))
	data["afk"] = {"last_claim": last_seen, "quick_day": "", "quick_used": 0}
	return data
