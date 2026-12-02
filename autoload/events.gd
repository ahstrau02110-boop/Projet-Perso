extends Node
## Bus de signaux global. Les systèmes communiquent uniquement via ces signaux.
## Signaux ajoutés au fil des phases, toujours nommés au passé.

# Run
signal run_started()

# Joueur
signal player_hp_changed(current: float, maximum: float)
signal player_died()

# Ennemis
signal enemy_died(data: EnemyData, position: Vector2)

# Expérience et niveaux
signal xp_collected(amount: float)
signal xp_changed(current: float, required: float, level: int)
signal level_gained(level: int)
signal upgrade_chosen(upgrade: LevelUpgradeData)
