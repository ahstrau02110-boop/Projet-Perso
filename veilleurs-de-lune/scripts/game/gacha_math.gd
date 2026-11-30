class_name GachaMath
extends RefCounted
## Taux réels (consolidés) d'une bannière, calculés exactement : chaîne de Markov sur
## (tirages depuis légendaire, tirages depuis épique), distribution stationnaire par
## itération. Sert à l'affichage « taux réel » et de référence au test statistique.


## Retourne {legendary, epic, rare, common} en probabilités (somme 1),
## plus "featured_share" (part de la vedette parmi les légendaires) pour une bannière vedette.
static func consolidated(banner: Dictionary, iterations: int = 4000) -> Dictionary:
	var hard := int(banner["hard_pity"])
	var eg := int(banner["epic_guarantee"])
	var rates: Dictionary = banner["rates"]
	var low_total := float(int(rates["epic"]) + int(rates["rare"]) + int(rates["common"]))
	var q_epic := int(rates["epic"]) / low_total
	var q_rare := int(rates["rare"]) / low_total
	var q_common := int(rates["common"]) / low_total
	# état (sl, se) : sl ∈ [0, hard−1], se ∈ [0, eg−1] ; index = sl × eg + se
	var size := hard * eg
	var pi := PackedFloat64Array()
	pi.resize(size)
	pi[0] = 1.0
	var out := {"legendary": 0.0, "epic": 0.0, "rare": 0.0, "common": 0.0}
	for it in iterations:
		var nxt := PackedFloat64Array()
		nxt.resize(size)
		var acc := {"legendary": 0.0, "epic": 0.0, "rare": 0.0, "common": 0.0}
		for sl in hard:
			for se in eg:
				var p := pi[sl * eg + se]
				if p == 0.0:
					continue
				var pl := GachaEngine.legendary_rate(banner, sl + 1) / 1000.0
				acc["legendary"] += p * pl
				nxt[0] += p * pl
				var rest := p * (1.0 - pl)
				if rest <= 0.0:
					continue
				var sl2 := mini(sl + 1, hard - 1)
				if se + 1 >= eg:
					acc["epic"] += rest
					nxt[sl2 * eg] += rest
				else:
					acc["epic"] += rest * q_epic
					nxt[sl2 * eg] += rest * q_epic
					acc["rare"] += rest * q_rare
					acc["common"] += rest * q_common
					nxt[sl2 * eg + se + 1] += rest * (q_rare + q_common)
		pi = nxt
		if it == iterations - 1:
			out = acc
	if banner.get("kind", "") == "featured":
		# 50/50 avec garantie : sur un cycle, 1 vedette pour 1 + (1 − s) légendaires
		# → part = 1 / (2 − s) ; pour s = 1/2 → 2/3
		var s := int(banner.get("featured_share", 500)) / 1000.0
		out["featured_share"] = 1.0 / (2.0 - s)
	return out


## Espérance du nombre de tirages pour un légendaire (renouvellement exact).
static func expected_pulls_to_legendary(banner: Dictionary) -> float:
	var survive := 1.0
	var e := 0.0
	for n in range(1, int(banner["hard_pity"]) + 1):
		var p := GachaEngine.legendary_rate(banner, n) / 1000.0
		e += n * survive * p
		survive *= (1.0 - p)
	return e
