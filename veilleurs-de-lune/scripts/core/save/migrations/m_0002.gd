class_name M0002
extends RefCounted
## Sauvegarde v2 → v3 (P4) : onboarding, quêtes, tour, donjons, boutique.
## Un joueur qui a déjà joué (au moins une étape terminée) ne refait pas le tutoriel ;
## il reçoit tout de même les parchemins novices (l'invocation garantie reste accessible).


static func migrate(data: Dictionary) -> Dictionary:
	var cleared: Array = data.get("campaign", {}).get("cleared", [])
	var veteran := not cleared.is_empty()
	data["onboarding"] = {"step": 0, "done": veteran, "granted": []}
	if veteran:
		var mats: Dictionary = data.get_or_add("inventory", {}).get_or_add("materials", {})
		mats["scroll_beginner"] = int(mats.get("scroll_beginner", 0)) + 10
		data["onboarding"]["granted"] = ["summon_gift"]
	return data
