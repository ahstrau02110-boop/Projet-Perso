class_name BattleTargeting
extends RefCounted
## Sélection des cibles. Ordre toujours déterministe (tri stable par critère puis uid).
## Provocation : un ennemi vivant provoquant attire les sélecteurs mono-cible
## (sauf back_row, signature des assassins, et all).

const TAUNTABLE := ["nearest", "lowest_hp", "lowest_hp_pct", "random", "highest_atk", "front_row"]


static func select(caster: BattleUnit, targeting: Dictionary, units: Array[BattleUnit], rng: BattleRng) -> Array[BattleUnit]:
	var side: String = targeting.get("side", "enemy")
	var selector: String = targeting.get("selector", "nearest")
	var count: int = int(targeting.get("count", 1))
	var fallback: String = targeting.get("fallback", "nearest")
	if side == "self" or selector == "self":
		return [caster] as Array[BattleUnit]
	var pool: Array[BattleUnit] = []
	for u in units:
		if not u.alive:
			continue
		if side == "enemy" and u.team != caster.team:
			pool.append(u)
		elif side == "ally" and u.team == caster.team:
			if targeting.get("exclude_self", false) and u == caster:
				continue
			pool.append(u)
	if pool.is_empty():
		return [] as Array[BattleUnit]
	if side == "enemy" and selector in TAUNTABLE:
		var taunters: Array[BattleUnit] = pool.filter(func(u: BattleUnit) -> bool: return u.has_flag("taunt"))
		if not taunters.is_empty():
			taunters.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool: return a.uid < b.uid)
			return taunters.slice(0, count)
	var out := _apply_selector(caster, selector, pool, count, rng)
	if out.is_empty() and fallback != "none" and fallback != selector:
		out = _apply_selector(caster, fallback, pool, count, rng)
	return out


static func _apply_selector(caster: BattleUnit, selector: String, pool: Array[BattleUnit], count: int, rng: BattleRng) -> Array[BattleUnit]:
	var p: Array[BattleUnit] = pool.duplicate()
	match selector:
		"all":
			p.sort_custom(_by_uid)
			return p
		"nearest":
			p.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
				var ka := _nearest_key(caster, a)
				var kb := _nearest_key(caster, b)
				return ka < kb if ka != kb else a.uid < b.uid)
		"lowest_hp":
			p.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
				return a.hp < b.hp if a.hp != b.hp else a.uid < b.uid)
		"lowest_hp_pct":
			p.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
				var pa := a.hp_permille()
				var pb := b.hp_permille()
				return pa < pb if pa != pb else a.uid < b.uid)
		"highest_atk":
			p.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
				var aa := a.stat("atk")
				var ab := b.stat("atk")
				return aa > ab if aa != ab else a.uid < b.uid)
		"back_row", "front_row":
			var want := "back" if selector == "back_row" else "front"
			var rowp: Array[BattleUnit] = p.filter(func(u: BattleUnit) -> bool: return u.row() == want)
			if rowp.is_empty():
				return [] as Array[BattleUnit]
			rowp.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
				var ka := absi(a.column() - caster.column())
				var kb := absi(b.column() - caster.column())
				return ka < kb if ka != kb else a.uid < b.uid)
			return rowp.slice(0, count)
		"marked":
			var marked: Array[BattleUnit] = p.filter(func(u: BattleUnit) -> bool: return u.has_flag("mark"))
			marked.sort_custom(_by_uid)
			return marked.slice(0, count)
		"random":
			p.sort_custom(_by_uid)
			# Fisher-Yates partiel, tirages dans un ordre fixe
			for i in mini(count, p.size()):
				var j := i + rng.range_int(0, p.size() - 1 - i)
				var tmp := p[i]
				p[i] = p[j]
				p[j] = tmp
			return p.slice(0, count)
	return p.slice(0, count)


## Ligne avant d'abord, puis distance latérale.
static func _nearest_key(caster: BattleUnit, u: BattleUnit) -> int:
	return (0 if u.row() == "front" else 100) + absi(u.column() - caster.column())


static func _by_uid(a: BattleUnit, b: BattleUnit) -> bool:
	return a.uid < b.uid
