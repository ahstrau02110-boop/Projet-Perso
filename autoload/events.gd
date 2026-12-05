extends Node
## Bus de signaux global. Les systèmes communiquent uniquement via ces signaux.
## Signaux ajoutés au fil des phases, toujours nommés au passé.

# Run
signal run_started()
signal run_ended(rewards: RunRewards)
## Méta (repaire) modifiée : achat, éclosion, récompenses créditées.
signal lair_changed()
signal victory_reached(tiers_completed: int)
signal endless_chosen()
signal finish_chosen()

# Vagues
signal wave_started(plan: WavePlan)
signal wave_ended(plan: WavePlan)
signal next_wave_requested()

# Boutique et inventaire
signal shop_opened()
signal shop_closed()
signal inventory_changed()
signal gold_changed(amount: int)

# Joueur
signal player_hp_changed(current: float, maximum: float)
signal player_died()
## Charge du dragon : déplacement `offset` en `duration` secondes, invulnérable pendant la charge.
signal dash_triggered(offset: Vector2, duration: float)
## Attaque ennemie (projectile, zone, regard) qui atteint le dragon (dégâts avant armure).
signal player_hit(damage: float)
## Ralentissement du dragon (regard de la Gorgone…) : vitesse × `factor` pendant `duration` s.
signal player_slowed(factor: float, duration: float)

# Ennemis
signal enemy_died(data: EnemyData, position: Vector2)
signal elite_killed(data: EnemyData, position: Vector2)
## Un ennemi invoque des renforts (le spawner les fait apparaître autour de `position`).
signal minions_summoned(data: EnemyData, position: Vector2, count: int)
signal boss_spawned(data: EnemyData)
signal boss_hp_changed(current: float, maximum: float)
signal boss_died(data: EnemyData)

# Expérience et niveaux (les choix sont proposés en fin de vague)
signal xp_collected(amount: float)
signal xp_changed(current: float, required: float, level: int)
signal level_gained(level: int)
signal level_up_requested()
signal upgrade_chosen(upgrade: LevelUpgradeData)
signal level_ups_completed()
signal dragon_evolved(stage: DragonStageData)

# Synergies (première découverte d'une réaction ou fusion : grimoire)
signal reaction_discovered(reaction: ReactionData, position: Vector2)
## `fusion` est un FusionData (typé Resource : référencer FusionData ici crée un cycle de scripts
## qui fuit à la fermeture en Godot 4.3).
signal weapon_fused(fusion: Resource, first_time: bool)
