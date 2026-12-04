# Génère les .tres des boss (patterns data-driven). Usage ponctuel : python3 tools/gen_bosses.py
from gen_enemies import write

def boss(id, name, tier, hp, speed, contact, radius, xp, gems, color, kind, attacks, **extra):
    fields = dict(id="&" + id, display_name=name, tier=tier, max_hp=hp, speed=speed, contact_damage=contact,
                  radius=radius, xp_value=xp, gem_reward=gems, knockback_resistance=1.0, is_boss=True)
    fields.update(extra)
    fields.update(color=color, placeholder_kind=kind)
    write("data/enemies/%s.tres" % id, fields, attacks)

RED = "Color(0.95, 0.35, 0.3, 1)"
boss("boss_captain", "Capitaine", 2, 1500.0, 125.0, 6.0, 44.0, 20.0, 3, "Color(0.65, 0.15, 0.2, 1)", 3, [
    dict(kind="charge", cooldown=5.0, attack_range=520.0, windup=0.8, speed=640.0, duration=0.7),
    dict(kind="projectile", cooldown=3.5, attack_range=650.0, damage=3.0, count=5, spread_degrees=60.0, speed=300.0, radius=11.0, color=RED),
    dict(kind="summon", cooldown=9.0, attack_range=3000.0, count=4, summon="soldier_spearman"),
])
boss("boss_gorgon", "Gorgone", 4, 45000.0, 110.0, 10.0, 60.0, 60.0, 10, "Color(0.25, 0.7, 0.55, 1)", 1, [
    dict(kind="gaze", cooldown=6.0, attack_range=750.0, damage=6.0, windup=1.0, angle_degrees=50.0, slow_factor=0.25, duration=2.0, color="Color(0.4, 1, 0.6, 1)"),
    dict(kind="projectile", cooldown=4.5, attack_range=900.0, damage=3.0, count=16, spread_degrees=360.0, speed=260.0, radius=12.0, color="Color(0.45, 0.9, 0.5, 1)"),
    dict(kind="summon", cooldown=12.0, attack_range=3000.0, count=3, summon="soldier_archer"),
], preferred_distance=300.0)
boss("boss_hydra", "Hydre", 4, 60000.0, 100.0, 12.0, 64.0, 80.0, 15, "Color(0.5, 0.3, 0.75, 1)", 2, [
    dict(kind="projectile", cooldown=2.6, attack_range=850.0, damage=3.0, count=7, spread_degrees=80.0, speed=320.0, radius=12.0, color="Color(0.6, 0.9, 0.3, 1)"),
    dict(kind="zone", cooldown=5.0, attack_range=850.0, damage=6.0, count=4, radius=90.0, windup=1.1, color="Color(0.55, 0.85, 0.25, 1)"),
    dict(kind="summon", cooldown=14.0, attack_range=3000.0, count=3, summon="creature_harpy"),
])
boss("boss_chimera", "Chimère", 4, 55000.0, 135.0, 12.0, 60.0, 80.0, 15, "Color(0.9, 0.55, 0.2, 1)", 0, [
    dict(kind="charge", cooldown=4.5, attack_range=600.0, windup=0.7, speed=720.0, duration=0.7),
    dict(kind="zone", cooldown=4.0, attack_range=800.0, damage=6.0, count=3, radius=100.0, windup=1.0, color="Color(1, 0.45, 0.15, 1)"),
    dict(kind="projectile", cooldown=3.0, attack_range=750.0, damage=3.5, count=3, spread_degrees=30.0, speed=420.0, radius=13.0, color="Color(1, 0.6, 0.2, 1)"),
])
boss("boss_cerberus", "Cerbère", 4, 55000.0, 150.0, 14.0, 58.0, 80.0, 15, "Color(0.35, 0.2, 0.25, 1)", 3, [
    dict(kind="charge", cooldown=2.8, attack_range=650.0, windup=0.6, speed=760.0, duration=0.55),
    dict(kind="projectile", cooldown=3.6, attack_range=900.0, damage=3.0, count=12, spread_degrees=360.0, speed=300.0, radius=12.0, color="Color(1, 0.35, 0.15, 1)"),
    dict(kind="summon", cooldown=12.0, attack_range=3000.0, count=2, summon="creature_minotaur"),
])
boss("boss_kraken", "Kraken", 4, 65000.0, 80.0, 12.0, 66.0, 90.0, 18, "Color(0.2, 0.45, 0.8, 1)", 1, [
    dict(kind="zone", cooldown=3.6, attack_range=1100.0, damage=6.0, count=6, radius=80.0, windup=1.2, color="Color(0.3, 0.6, 1, 1)"),
    dict(kind="projectile", cooldown=5.0, attack_range=1100.0, damage=3.0, count=24, spread_degrees=360.0, speed=220.0, radius=12.0, color="Color(0.25, 0.5, 0.95, 1)"),
    dict(kind="gaze", cooldown=9.0, attack_range=800.0, damage=5.0, windup=1.1, angle_degrees=70.0, slow_factor=0.4, duration=1.5, color="Color(0.2, 0.3, 0.9, 1)"),
], preferred_distance=450.0)
