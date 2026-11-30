class_name GachaEngine
extends RefCounted
## Un tirage, isolé et pur. Le compteur de pity est un Dictionary modifié en place :
##   since_legendary : tirages depuis le dernier légendaire
##   since_epic      : tirages depuis le dernier épique ou mieux
##   guaranteed      : le prochain légendaire sera la vedette (50/50 perdu)
## Règles (tout vient de la bannière) :
##  - taux légendaire au n-ième tirage sans légendaire :
##      base + max(0, n − start + 1) × step  (pity doux), 1000 ‰ si n ≥ hard_pity (pity dur) ;
##  - si pas de légendaire et n_épique ≥ epic_guarantee : épique garanti ;
##  - sinon tirage épique/rare/commun au prorata des taux de base ;
##  - bannière vedette : légendaire = vedette avec featured_share ‰, sinon un autre
##    légendaire du pool et le suivant est garanti vedette.


static func new_pity() -> Dictionary:
	return {"since_legendary": 0, "since_epic": 0, "guaranteed": false}


static func legendary_rate(banner: Dictionary, n: int) -> int:
	if n >= int(banner["hard_pity"]):
		return 1000
	var soft: Dictionary = banner["soft_pity"]
	var extra := maxi(0, n - int(soft["start"]) + 1) * int(soft["step"])
	return mini(1000, int(banner["rates"]["legendary"]) + extra)


static func pull(pity: Dictionary, banner: Dictionary, rng: RandomNumberGenerator) -> Dictionary:
	var n := int(pity["since_legendary"]) + 1
	var res := {"rarity": "", "hero": "", "featured": false, "lost_5050": false, "pity": n}
	if rng.randi_range(0, 999) < legendary_rate(banner, n):
		res["rarity"] = "legendary"
		pity["since_legendary"] = 0
		pity["since_epic"] = 0
		var pool: Array = banner["pool"]["legendary"]
		if banner["kind"] == "featured":
			var feat: String = banner["featured"]
			if pity["guaranteed"] or rng.randi_range(0, 999) < int(banner.get("featured_share", 500)):
				res["hero"] = feat
				res["featured"] = true
				pity["guaranteed"] = false
			else:
				var others := pool.filter(func(h: String) -> bool: return h != feat)
				res["hero"] = others[rng.randi_range(0, others.size() - 1)] if not others.is_empty() else feat
				res["lost_5050"] = true
				pity["guaranteed"] = true
		else:
			res["hero"] = pool[rng.randi_range(0, pool.size() - 1)]
		return res
	pity["since_legendary"] = n
	var se := int(pity["since_epic"]) + 1
	var rates: Dictionary = banner["rates"]
	var rarity := ""
	if se >= int(banner["epic_guarantee"]):
		rarity = "epic"
	else:
		var total := int(rates["epic"]) + int(rates["rare"]) + int(rates["common"])
		var r := rng.randi_range(0, total - 1)
		if r < int(rates["epic"]):
			rarity = "epic"
		elif r < int(rates["epic"]) + int(rates["rare"]):
			rarity = "rare"
		else:
			rarity = "common"
	pity["since_epic"] = 0 if rarity == "epic" else se
	var p2: Array = banner["pool"][rarity]
	res["rarity"] = rarity
	res["hero"] = p2[rng.randi_range(0, p2.size() - 1)]
	return res
