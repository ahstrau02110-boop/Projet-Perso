class_name Formation
extends RefCounted
## Composition d'équipe : 5 emplacements (0-1 ligne avant, 2-4 ligne arrière).

const MAX := 5


## Valide puis applique une formation [{hero, slot}]. Retourne "" ou un code d'erreur.
static func apply(state: GameState, entries: Array) -> String:
	if entries.is_empty():
		return "team.need_one"
	if entries.size() > MAX:
		return "too_many"
	var heroes := {}
	var slots := {}
	for e in entries:
		var hid: String = e.get("hero", "")
		var slot := int(e.get("slot", -1))
		if not state.has_hero(hid):
			return "not_owned"
		if slot < 0 or slot >= MAX:
			return "bad_slot"
		if heroes.has(hid) or slots.has(slot):
			return "duplicate"
		heroes[hid] = true
		slots[slot] = true
	state.formation().clear()
	for e in entries:
		state.formation().append({"hero": e["hero"], "slot": int(e["slot"])})
	return ""


## Équipe automatique : les 5 plus puissants ; ceux qui préfèrent l'avant prennent les slots 0-1.
static func auto(data: DataLoader, state: GameState) -> Array:
	var prog := HeroProgression.new(data)
	var ids: Array = state.heroes().keys()
	var power := {}
	for id in ids:
		power[id] = HeroProgression.power(prog.final_stats(state, id))
	ids.sort_custom(func(a: String, b: String) -> bool:
		return power[a] > power[b] if power[a] != power[b] else a < b)
	var team := ids.slice(0, MAX)
	var front: Array = team.filter(func(h: String) -> bool: return data.heroes[h].row_pref == "front")
	var back: Array = team.filter(func(h: String) -> bool: return data.heroes[h].row_pref != "front")
	var order := front + back
	var free_front := [0, 1]
	var free_back := [2, 3, 4]
	var out: Array = []
	for h in order:
		var want_front: bool = data.heroes[h].row_pref == "front"
		var slot: int
		if want_front and not free_front.is_empty():
			slot = free_front.pop_front()
		elif not want_front and not free_back.is_empty():
			slot = free_back.pop_front()
		elif not free_front.is_empty():
			slot = free_front.pop_front()
		else:
			slot = free_back.pop_front()
		out.append({"hero": h, "slot": slot})
	return out
