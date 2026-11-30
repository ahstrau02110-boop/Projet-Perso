class_name BattleSimulator
extends RefCounted
## Simulateur de combat auto 5v5 — logique pure, déterministe.
##
## Pas fixe (tick_ms, 100 ms). À chaque tick, dans cet ordre :
##  1. (tick 0) apparition, jauges ATB initiales aléatoires, passifs battle_start
##  2. ultimes demandés (manuel) puis ultimes automatiques
##  3. résolution des sorts arrivés à l'impact (impact_t, puis uid)
##  4. statuts : ticks DoT/HoT, expirations ; boucliers ; passifs périodiques
##  5. verrous d'animation et temps de recharge
##  6. ATB : remplissage, puis actions des unités prêtes (jauge ↓, vitesse ↓, uid ↑)
##  7. fin de combat (équipe anéantie, ou temps écoulé = défaite de l'attaquant)
## Un sort se lance (ACTION_START), puis se résout à l'impact : les cibles sont
## choisies à l'impact, et le sort est annulé si le lanceur meurt entre-temps.
## La vue ne calcule rien : elle rejoue le BattleLog.

const TEAM_A := 0
const TEAM_B := 1
const MAX_UNITS_PER_TEAM := 5
## Temps par défaut (ms) si la compétence ne précise pas son timing
const DEFAULT_TIMING := {
	"basic": {"impact": 300, "lock": 600},
	"active": {"impact": 400, "lock": 900},
	"ultimate": {"impact": 600, "lock": 1400},
	"passive": {"impact": 0, "lock": 0},
}

var data: DataLoader
var setup: BattleSetup
var rules: Dictionary
var cycle: Array
var faction_bonus: Dictionary
var rng: BattleRng
var units: Array[BattleUnit] = []
var log := BattleLog.new()
var t_ms := 0
var tick := 0
var finished := false
var winner := -1
var end_reason := ""

var _pending: Array[Dictionary] = []   # sorts en cours : {impact_t, caster, skill, kind}
var _inputs_by_tick: Dictionary = {}   # tick -> Array[int] uids
var _next_uid := 1
var _trigger_depth := 0
var _stats := {}                       # uid -> {dmg_dealt, dmg_taken, healed, kills}


func _init(data_loader: DataLoader, battle_setup: BattleSetup) -> void:
	data = data_loader
	setup = battle_setup
	rules = data.rules["battle"]
	cycle = data.rules["faction_cycle"]
	faction_bonus = data.rules["faction_bonus"]
	rng = BattleRng.new(setup.seed)
	log.setup = setup.to_dict()
	for inp in setup.inputs:
		_inputs_by_tick.get_or_add(int(inp["tick"]), []).append(int(inp["uid"]))
	for spec in setup.team_a:
		_spawn(spec, TEAM_A, false)
	for spec in setup.team_b:
		_spawn(spec, TEAM_B, false)


# ---------------------------------------------------------------- API publique

func run_to_end() -> BattleLog:
	while not finished:
		step()
	return log


func step(n: int = 1) -> void:
	for i in n:
		if finished:
			return
		_tick()


## Demande d'ultime manuelle : appliquée au tick suivant et enregistrée dans le setup.
func queue_input(uid: int) -> bool:
	var u := unit(uid)
	if u == null or not u.alive or u.team != TEAM_A or finished:
		return false
	var at := tick
	_inputs_by_tick.get_or_add(at, []).append(uid)
	setup.inputs.append({"tick": at, "uid": uid})
	log.setup["inputs"] = setup.inputs.duplicate(true)
	return true


## Mode « auto » côté vue : l'ultime est prêt et la politique d'IA du héros l'autorise.
## La vue envoie alors une entrée (enregistrée), ce qui garde le replay exact.
func auto_ult_wanted(uid: int) -> bool:
	var u := unit(uid)
	if u == null or not u.alive or u.ult_requested:
		return false
	var ult: SkillDef = u.skills.get("ultimate")
	return ult != null and u.can_cast_skills() and u.energy >= ult.energy_cost and _ult_policy_ok(u)


func unit(uid: int) -> BattleUnit:
	for u in units:
		if u.uid == uid:
			return u
	return null


func alive_count(team: int) -> int:
	var n := 0
	for u in units:
		if u.alive and u.team == team:
			n += 1
	return n


# ---------------------------------------------------------------- boucle

func _tick() -> void:
	if tick == 0:
		_battle_start()
	# 2. ultimes
	for uid in _inputs_by_tick.get(tick, []):
		var u := unit(uid)
		if u and u.alive:
			u.ult_requested = true
	for u in _sorted_units():
		if _wants_ult(u):
			_start_cast(u, "ultimate")
	# 3. impacts
	_resolve_due_casts()
	# 4. statuts, boucliers, passifs périodiques
	for u in _sorted_units():
		if u.alive:
			_update_statuses(u)
	for u in _sorted_units():
		if u.alive:
			_update_periodic(u)
	# 5. verrous et recharges
	var dt: int = rules["tick_ms"]
	for u in units:
		if not u.alive:
			continue
		u.lock_ms = maxi(0, u.lock_ms - dt)
		for k in u.cooldowns.keys():
			u.cooldowns[k] = maxi(0, int(u.cooldowns[k]) - dt)
	# 6. ATB
	var threshold: int = rules["atb_threshold"]
	var ready: Array[BattleUnit] = []
	for u in _sorted_units():
		if not u.alive or u.has_flag("stun"):
			continue
		u.atb = mini(threshold, u.atb + u.stat("spd") * dt / 10)
		if u.atb >= threshold and u.can_act():
			ready.append(u)
	ready.sort_custom(func(a: BattleUnit, b: BattleUnit) -> bool:
		if a.atb != b.atb:
			return a.atb > b.atb
		var sa := a.stat("spd")
		var sb := b.stat("spd")
		return sa > sb if sa != sb else a.uid < b.uid)
	for u in ready:
		if finished or not u.can_act():
			continue
		u.atb -= threshold
		var active: SkillDef = u.skills.get("active")
		if active and u.can_cast_skills() and int(u.cooldowns.get(active.id, 0)) <= 0:
			_start_cast(u, "active")
		else:
			_start_cast(u, "basic")
	# 7. fin
	_check_end()
	t_ms += dt
	tick += 1
	if not finished and t_ms >= setup.max_ms:
		_end(TEAM_B, "timeout")


func _battle_start() -> void:
	var max_init: int = int(rules["atb_threshold"]) * int(rules.get("initial_atb_max", 0)) / 1000
	for u in _sorted_units():
		u.atb = rng.range_int(0, max_init) if max_init > 0 else 0
	for u in _sorted_units():
		for p in u.passives:
			if p.trigger.get("on") == "battle_start":
				_fire_passive(u, p, null)


func _sorted_units() -> Array[BattleUnit]:
	# units est déjà trié par uid (ajout séquentiel) ; copie pour itérer sans effet de bord
	return units.duplicate()


# ---------------------------------------------------------------- apparition

func _spawn(spec: Dictionary, team: int, summoned: bool) -> BattleUnit:
	var u := BattleUnit.new()
	u.uid = _next_uid
	_next_uid += 1
	u.team = team
	u.slot = int(spec["slot"])
	u.def_id = spec["id"]
	u.kind = spec["kind"]
	u.faction = spec["faction"]
	u.role = spec["role"]
	u.level = int(spec["level"])
	u.is_boss = spec.get("is_boss", false)
	u.ai = spec.get("ai", {})
	for k in spec["stats"]:
		u.base[k] = int(spec["stats"][k])
	u.max_hp = u.base["hp"]
	u.hp = u.max_hp
	for kind_name in spec["skills"]:
		var sk: SkillDef = data.skills[spec["skills"][kind_name]]
		if sk.kind == "passive":
			u.passives.append(sk)
		else:
			u.skills[sk.kind] = sk
			if sk.kind == "active":
				u.cooldowns[sk.id] = sk.initial_cooldown_ms
	for p in spec.get("phases", []):
		u.phases.append(p)
	units.append(u)
	_stats[u.uid] = {"dmg_dealt": 0, "dmg_taken": 0, "healed": 0, "kills": 0}
	_log(SPAWN_TYPE(summoned), -1, u.uid, {
		"id": u.def_id, "kind": u.kind, "team": team, "slot": u.slot, "level": u.level,
		"faction": u.faction, "role": u.role, "max_hp": u.max_hp, "hp": u.hp,
		"is_boss": u.is_boss, "scale": float(spec.get("scale", 1.0)),
	})
	return u


static func SPAWN_TYPE(summoned: bool) -> String:
	return BattleLog.SUMMON if summoned else BattleLog.SPAWN


# ---------------------------------------------------------------- lancement / résolution

func _wants_ult(u: BattleUnit) -> bool:
	var ult: SkillDef = u.skills.get("ultimate")
	if ult == null or not u.can_cast_skills() or u.energy < ult.energy_cost:
		return false
	if u.team == TEAM_A and setup.ult_mode_a == "manual":
		return u.ult_requested
	return u.ult_requested or _ult_policy_ok(u)


func _ult_policy_ok(u: BattleUnit) -> bool:
	match u.ai.get("ult_policy", "asap"):
		"enemies_ge_n":
			return alive_count(1 - u.team) >= int(u.ai.get("ult_param", 2))
		"ally_hp_below":
			for a in units:
				if a.alive and a.team == u.team and a.hp_permille() < int(u.ai.get("ult_param", 500)):
					return true
			return false
	return true


func _start_cast(u: BattleUnit, kind: String) -> void:
	var sk: SkillDef = u.skills.get(kind)
	if sk == null:
		return
	var timing := _timing(sk)
	if kind == "ultimate":
		u.energy = 0
		u.ult_requested = false
		_log(BattleLog.ENERGY, u.uid, u.uid, {"value": 0})
	elif kind == "active":
		u.cooldowns[sk.id] = sk.cooldown_ms
	u.lock_ms = timing["lock"]
	_log(BattleLog.ACTION_START, u.uid, -1, {"skill": sk.id, "kind": kind, "impact_ms": timing["impact"], "lock_ms": timing["lock"]})
	_pending.append({"impact_t": t_ms + int(timing["impact"]), "caster": u.uid, "skill": sk.id, "kind": kind})


func _timing(sk: SkillDef) -> Dictionary:
	var d: Dictionary = DEFAULT_TIMING[sk.kind]
	var delays: Array = sk.timing.get("hit_delays_ms", [])
	var impact: int = int(delays[0]) if not delays.is_empty() else int(sk.timing.get("cast_ms", d["impact"]))
	return {"impact": impact, "lock": int(sk.timing.get("lock_ms", d["lock"]))}


func _resolve_due_casts() -> void:
	var due: Array[Dictionary] = []
	var keep: Array[Dictionary] = []
	for p in _pending:
		if int(p["impact_t"]) <= t_ms:
			due.append(p)
		else:
			keep.append(p)
	_pending = keep
	due.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return a["impact_t"] < b["impact_t"] if a["impact_t"] != b["impact_t"] else a["caster"] < b["caster"])
	for p in due:
		if finished:
			return
		var u := unit(p["caster"])
		if u == null or not u.alive:
			continue
		var sk: SkillDef = data.skills[p["skill"]]
		var targets := BattleTargeting.select(u, sk.targeting, units, rng)
		var ids: Array[int] = []
		for t in targets:
			ids.append(t.uid)
		_log(BattleLog.SKILL_RESOLVE, u.uid, -1, {"skill": sk.id, "kind": p["kind"], "targets": ids})
		_apply_effects(u, sk, sk.effects, targets)
		if p["kind"] != "ultimate":
			_gain_energy(u, u.stat("energy_on_attack"))
		_fire_triggers(u, "on_attack", null)


# ---------------------------------------------------------------- effets

func _apply_effects(caster: BattleUnit, sk: SkillDef, effects: Array, skill_targets: Array[BattleUnit]) -> void:
	for e in effects:
		if finished:
			return
		var targets: Array[BattleUnit]
		var tgt: Variant = e.get("target", "skill")
		if tgt is Dictionary:
			targets = BattleTargeting.select(caster, tgt, units, rng)
		elif tgt == "self":
			targets = [caster]
		else:
			targets = skill_targets
		for t in targets:
			if not t.alive and e["type"] != "summon":
				continue
			if not _condition_ok(caster, t, e.get("condition", {})):
				continue
			if e.has("chance") and not rng.roll(int(e["chance"])):
				continue
			_apply_effect(caster, sk, e, t)
		if e["type"] == "summon" and targets.is_empty():
			_apply_effect(caster, sk, e, caster)


func _condition_ok(caster: BattleUnit, t: BattleUnit, c: Dictionary) -> bool:
	if c.has("target_hp_below") and t.hp_permille() >= int(c["target_hp_below"]):
		return false
	if c.has("caster_hp_below") and caster.hp_permille() >= int(c["caster_hp_below"]):
		return false
	if c.has("target_has_status") and t.find_status(c["target_has_status"]) == null:
		return false
	if c.has("target_lacks_status") and t.find_status(c["target_lacks_status"]) != null:
		return false
	return true


func _apply_effect(caster: BattleUnit, sk: SkillDef, e: Dictionary, t: BattleUnit) -> void:
	match e["type"]:
		"damage":
			_effect_damage(caster, sk, e, t)
		"heal":
			var basis_val: int = t.max_hp if e.get("basis", "caster") == "target_max_hp" else caster.stat(e.get("stat", "atk"))
			var amount := BattleFormulas.scaled(basis_val, int(e["mult"]))
			amount = amount * (1000 + caster.stat("heal_bonus")) / 1000
			_heal(caster, t, amount)
		"shield":
			var amount2 := BattleFormulas.scaled(caster.stat(e.get("stat", "atk")) if e.get("stat", "atk") != "hp" else caster.max_hp, int(e["mult"]))
			t.shields.append({"amount": amount2, "remaining_ms": int(e["duration_ms"])})
			_log(BattleLog.SHIELD_GAIN, caster.uid, t.uid, {"amount": amount2, "total": t.shield_total()})
		"apply_status":
			_apply_status(caster, t, e["status"], int(e["duration_ms"]), int(e.get("stacks", 1)), int(e.get("potency", 1000)))
		"cleanse":
			_remove_statuses(t, int(e["count"]), e.get("category", "any_negative"), "cleanse")
		"dispel":
			_remove_statuses(t, int(e["count"]), "buff", "dispel")
		"energy":
			_gain_energy(t, int(e["amount"]))
		"execute":
			if t.alive and t.hp_permille() < int(e["threshold"]):
				var dmg := t.hp
				_log(BattleLog.EXECUTE, caster.uid, t.uid, {"amount": dmg})
				_stats[caster.uid]["dmg_dealt"] += dmg
				_stats[t.uid]["dmg_taken"] += dmg
				t.hp = 0
				_kill(t, caster)
		"summon":
			_effect_summon(caster, e)


func _effect_damage(caster: BattleUnit, sk: SkillDef, e: Dictionary, t: BattleUnit) -> void:
	# Précision / esquive (les ultimes ne ratent pas)
	if sk.kind != "ultimate":
		var chance := BattleFormulas.hit_chance(caster.stat("accuracy"), t.stat("evasion"), int(rules.get("min_hit_chance", 500)))
		if not rng.roll(chance):
			_log(BattleLog.MISS, caster.uid, t.uid, {"skill": sk.id})
			return
	var crit := false
	if e.get("can_crit", true):
		crit = rng.roll(caster.stat("crit_rate"))
	var crit_mult: int = caster.stat("crit_dmg") if crit else 1000
	var rel := BattleFormulas.faction_relation(cycle, caster.faction, t.faction)
	var variance_range: int = int(rules.get("damage_variance", 0))
	var variance := 1000 + (rng.range_int(-variance_range, variance_range) if variance_range > 0 else 0)
	var mult: int = int(e["mult"])
	var bvs: Dictionary = e.get("bonus_vs_status", {})
	if not bvs.is_empty() and t.find_status(bvs["status"]) != null:
		mult = mult * int(bvs["mult"]) / 1000
	var stat_name: String = e.get("stat", "atk")
	var stat_val: int = caster.max_hp if stat_name == "hp" else caster.stat(stat_name)
	var bonus := caster.stat("dmg_bonus") - t.stat("dmg_reduction") + _flag_bonus(t)
	var defense := BattleFormulas.effective_defense(t.stat("def"), int(e.get("ignore_def", 0)))
	var dmg := BattleFormulas.damage(stat_val, mult, defense, int(rules["defense_constant"]),
		BattleFormulas.faction_mult(rel, faction_bonus), crit_mult, bonus, variance, int(rules["min_damage"]))
	_deal_damage(caster, t, dmg, crit, rel, "skill")


## Malus de la marque (ST-10) géré par la donnée du statut (dmg_reduction négatif) :
## rien en dur ici, point d'extension réservé.
func _flag_bonus(_t: BattleUnit) -> int:
	return 0


func _deal_damage(src: BattleUnit, t: BattleUnit, amount: int, crit: bool, rel: int, source: String) -> void:
	var absorbed := 0
	var remaining := amount
	var i := 0
	while remaining > 0 and i < t.shields.size():
		var sh: Dictionary = t.shields[i]
		var take := mini(remaining, int(sh["amount"]))
		sh["amount"] = int(sh["amount"]) - take
		remaining -= take
		absorbed += take
		i += 1
	var had_shield := not t.shields.is_empty()
	t.shields = t.shields.filter(func(sh: Dictionary) -> bool: return int(sh["amount"]) > 0)
	t.hp = maxi(0, t.hp - remaining)
	if src:
		_stats[src.uid]["dmg_dealt"] += amount
	_stats[t.uid]["dmg_taken"] += amount
	_log(BattleLog.HIT, src.uid if src else -1, t.uid, {"amount": amount, "crit": crit, "absorbed": absorbed,
		"hp": t.hp, "shield": t.shield_total(), "source": source, "faction": rel})
	if had_shield and t.shields.is_empty():
		_log(BattleLog.SHIELD_BREAK, -1, t.uid)
	if t.hp <= 0:
		_kill(t, src)
		return
	if source == "skill":
		_gain_energy(t, t.stat("energy_on_hit"))
		_fire_triggers(t, "on_hit_taken", src)
	_check_hp_thresholds(t)


func _heal(src: BattleUnit, t: BattleUnit, amount: int) -> void:
	if not t.alive or amount <= 0:
		return
	var real := mini(amount, t.max_hp - t.hp)
	t.hp += real
	_stats[src.uid]["healed"] += real
	_log(BattleLog.HEAL, src.uid, t.uid, {"amount": amount, "effective": real, "hp": t.hp})


func _gain_energy(u: BattleUnit, amount: int) -> void:
	if not u.alive or amount == 0:
		return
	var cap: int = rules["energy_max"]
	var before := u.energy
	u.energy = clampi(u.energy + amount, 0, cap)
	if u.energy != before:
		_log(BattleLog.ENERGY, u.uid, u.uid, {"value": u.energy})
		if before < cap and u.energy >= cap and u.skills.has("ultimate"):
			_log(BattleLog.ULT_READY, u.uid, u.uid)


func _apply_status(src: BattleUnit, t: BattleUnit, status_id: String, duration: int, stacks: int, potency: int) -> void:
	if not t.alive:
		return
	var d: StatusDef = data.statuses[status_id]
	var existing := t.find_status(status_id)
	if existing and d.stacking != "independent":
		match d.stacking:
			"ignore":
				return
			"refresh":
				existing.remaining_ms = maxi(existing.remaining_ms, duration)
				existing.source_atk = src.stat("atk")
			"stack":
				existing.stacks = mini(d.max_stacks, existing.stacks + stacks)
				existing.remaining_ms = maxi(existing.remaining_ms, duration)
				existing.source_atk = src.stat("atk")
		_log(BattleLog.STATUS_APPLY, src.uid, t.uid, {"status": status_id, "stacks": existing.stacks, "duration_ms": existing.remaining_ms})
		return
	var inst := BattleStatus.new(d, src.uid, src.stat("atk"), duration, mini(stacks, d.max_stacks), potency)
	t.statuses.append(inst)
	_log(BattleLog.STATUS_APPLY, src.uid, t.uid, {"status": status_id, "stacks": inst.stacks, "duration_ms": duration})


func _remove_statuses(t: BattleUnit, count: int, category: String, by: String) -> void:
	var removed := 0
	# les plus récents d'abord
	for i in range(t.statuses.size() - 1, -1, -1):
		if removed >= count:
			break
		var st := t.statuses[i]
		if not st.def.dispellable:
			continue
		var match_cat := false
		match category:
			"buff": match_cat = st.def.category == "buff"
			"debuff": match_cat = st.def.category == "debuff"
			"control": match_cat = st.def.category == "control"
			"any_negative": match_cat = st.is_negative()
		if match_cat:
			t.statuses.remove_at(i)
			removed += 1
			_log(BattleLog.STATUS_REMOVE, -1, t.uid, {"status": st.def.id, "by": by})


func _update_statuses(u: BattleUnit) -> void:
	var dt: int = rules["tick_ms"]
	# Itération sur une copie : un tick peut tuer l'unité ou déclencher un effet
	# (phase de boss, purification) qui modifie la liste des statuts.
	for st in u.statuses.duplicate():
		if not u.alive:
			return
		if not (st in u.statuses):
			continue
		if not st.def.tick.is_empty():
			st.tick_acc_ms += dt
			var interval: int = int(st.def.tick["interval_ms"])
			while st.tick_acc_ms >= interval and u.alive and st in u.statuses:
				st.tick_acc_ms -= interval
				var basis: int = st.source_atk if st.def.tick["basis"] == "caster_atk" else u.max_hp
				var amount: int = maxi(1, basis * int(st.def.tick["mult"]) / 1000 * st.stacks * st.potency / 1000)
				var src := unit(st.source_uid)
				_log(BattleLog.STATUS_TICK, st.source_uid, u.uid, {"status": st.def.id})
				if st.def.tick["kind"] == "damage":
					_deal_damage(src, u, amount, false, 0, "status")
				elif src:
					_heal(src, u, amount)
		if not u.alive:
			return
		if not (st in u.statuses):
			continue
		st.remaining_ms -= dt
		if st.remaining_ms <= 0:
			u.statuses.erase(st)
			_log(BattleLog.STATUS_EXPIRE, -1, u.uid, {"status": st.def.id})
	var before := u.shield_total()
	for sh in u.shields:
		sh["remaining_ms"] = int(sh["remaining_ms"]) - dt
	u.shields = u.shields.filter(func(sh: Dictionary) -> bool: return int(sh["remaining_ms"]) > 0)
	if before > 0 and u.shields.is_empty():
		_log(BattleLog.SHIELD_BREAK, -1, u.uid)


func _update_periodic(u: BattleUnit) -> void:
	for p in u.passives:
		if p.trigger.get("on") != "periodic":
			continue
		var acc: int = int(u.periodic_acc.get(p.id, 0)) + int(rules["tick_ms"])
		var interval: int = maxi(100, int(p.trigger.get("param", 5000)))
		if acc >= interval:
			acc -= interval
			_fire_passive(u, p, null)
		u.periodic_acc[p.id] = acc


func _effect_summon(caster: BattleUnit, e: Dictionary) -> void:
	for n in int(e["count"]):
		var slot := _free_slot(caster.team, e.get("slot", "free"))
		if slot < 0:
			return
		var spec := TeamBuilder.enemy_spec(data, e["unit"], maxi(1, caster.level + int(e.get("level_offset", 0))), slot)
		var u := _spawn(spec, caster.team, true)
		u.atb = 0


func _free_slot(team: int, pref: String) -> int:
	var used: Array[int] = []
	for u in units:
		if u.alive and u.team == team:
			used.append(u.slot)
	var order: Array[int] = [0, 1, 2, 3, 4]
	if pref == "back":
		order = [2, 3, 4, 0, 1]
	for s in order:
		if not (s in used):
			return s
	return -1


# ---------------------------------------------------------------- morts, déclencheurs, phases

func _kill(t: BattleUnit, killer: BattleUnit) -> void:
	if not t.alive:
		return
	t.alive = false
	t.statuses.clear()
	t.shields.clear()
	t.energy = 0
	_log(BattleLog.DEATH, killer.uid if killer else -1, t.uid)
	if killer:
		_stats[killer.uid]["kills"] += 1
		_fire_triggers(killer, "on_kill", t)
	for a in _sorted_units():
		if a.alive and a.team == t.team:
			_fire_triggers(a, "on_ally_death", t)
	_check_end()


func _fire_triggers(u: BattleUnit, on: String, other: BattleUnit) -> void:
	if not u.alive or finished:
		return
	for p in u.passives:
		if p.trigger.get("on") == on:
			_fire_passive(u, p, other)


func _fire_passive(u: BattleUnit, p: SkillDef, _other: BattleUnit) -> void:
	if p.trigger.get("once", false):
		if u.fired_once.has(p.id):
			return
		u.fired_once[p.id] = true
	# Garde-fou : chaînes de déclencheurs bornées (pas de boucle infinie)
	if _trigger_depth >= int(rules.get("max_trigger_depth", 32)):
		return
	_trigger_depth += 1
	var targets := BattleTargeting.select(u, p.targeting, units, rng)
	_log(BattleLog.SKILL_RESOLVE, u.uid, -1, {"skill": p.id, "kind": "passive", "targets": targets.map(func(x: BattleUnit) -> int: return x.uid)})
	_apply_effects(u, p, p.effects, targets)
	_trigger_depth -= 1


func _check_hp_thresholds(u: BattleUnit) -> void:
	if not u.alive:
		return
	for p in u.passives:
		if p.trigger.get("on") == "hp_below" and u.hp_permille() < int(p.trigger.get("param", 500)):
			if not u.fired_once.has(p.id):
				u.fired_once[p.id] = true
				_fire_passive(u, p, null)
	while u.phase_index < u.phases.size() and u.hp_permille() < int(u.phases[u.phase_index]["hp_below"]):
		_enter_phase(u, u.phases[u.phase_index])
		u.phase_index += 1


func _enter_phase(u: BattleUnit, ph: Dictionary) -> void:
	for m in ph.get("stat_mods", []):
		u.perm_mods.append(m)
	for sid in ph.get("remove_skills", []):
		var rk: SkillDef = data.skills[sid]
		if u.skills.get(rk.kind) == rk:
			u.skills.erase(rk.kind)
		u.passives.erase(rk)
	for sid in ph.get("add_skills", []):
		var sk: SkillDef = data.skills[sid]
		if sk.kind == "passive":
			u.passives.append(sk)
		else:
			u.skills[sk.kind] = sk
			if sk.kind == "active":
				u.cooldowns[sk.id] = sk.initial_cooldown_ms
	_log(BattleLog.PHASE_CHANGE, u.uid, u.uid, {"phase": u.phase_index + 1, "asset_state": ph.get("asset_state", "normal")})
	var effects: Array = ph.get("on_enter_effects", [])
	if not effects.is_empty():
		var phase_skill := SkillDef.new()
		phase_skill.id = "%s_phase_%d" % [u.def_id, u.phase_index + 1]
		phase_skill.kind = "passive"
		_trigger_depth += 1
		_apply_effects(u, phase_skill, effects, [u] as Array[BattleUnit])
		_trigger_depth -= 1


func _check_end() -> void:
	if finished:
		return
	var a := alive_count(TEAM_A)
	var b := alive_count(TEAM_B)
	if b == 0:
		_end(TEAM_A, "wipe")
	elif a == 0:
		_end(TEAM_B, "wipe")


func _end(w: int, reason: String) -> void:
	finished = true
	winner = w
	end_reason = reason
	_pending.clear()
	log.result = {"winner": w, "reason": reason, "duration_ms": t_ms, "ticks": tick, "stats": _stats, "rng_draws": rng.draws}
	log.add(t_ms, BattleLog.BATTLE_END, -1, -1, {"winner": w, "reason": reason})


func _log(type: String, src: int, dst: int, d: Dictionary = {}) -> void:
	if finished and type != BattleLog.BATTLE_END:
		return  # rien après la fin du combat
	if setup.record_events or type == BattleLog.BATTLE_END:
		log.add(t_ms, type, src, dst, d)
