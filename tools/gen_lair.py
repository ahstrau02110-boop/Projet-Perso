# Génère les améliorations du repaire (data/lair/upgrades). Usage ponctuel : python3 tools/gen_lair.py
EFFECT = {"stat": 0, "gold_rate": 1, "egg_rate": 2, "start_gold": 3, "slots": 4}
UPGRADES = [
    # fichier, id, nom, description, effet, stat, multiplicateur, valeur, décroissance, niveau max, monnaie (0 or, 1 gemmes), coût, croissance
    ("01_treasury", "treasury", "Trésor", "Le repaire amasse de l'or, même en ton absence.", "gold_rate", "", False, 30.0, 0.9, 10, 0, 60, 1.55),
    ("02_nest", "nest", "Nid douillet", "Les œufs éclosent plus vite.", "egg_rate", "", False, 0.25, 0.9, 8, 0, 100, 1.7),
    ("03_purse", "purse", "Bourse de départ", "De l'or en poche au début de chaque run.", "start_gold", "", False, 10.0, 0.9, 8, 0, 80, 1.6),
    ("04_scales", "scales", "Écailles robustes", "PV max en plus.", "stat", "max_hp", False, 3.0, 0.85, 10, 0, 50, 1.5),
    ("05_claws", "claws", "Griffes aiguisées", "Tous les dégâts augmentent.", "stat", "damage", True, 0.05, 0.85, 10, 0, 70, 1.5),
    ("06_wings", "wings", "Ailes agiles", "Vitesse de déplacement.", "stat", "move_speed", True, 0.03, 0.9, 6, 0, 60, 1.6),
    ("07_magnet", "magnet", "Flair du trésor", "Rayon de ramassage.", "stat", "pickup_range", False, 20.0, 0.85, 5, 0, 40, 1.5),
    ("08_shell", "shell", "Carapace", "Armure permanente.", "stat", "armor", False, 1.0, 0.85, 5, 1, 5, 1.6),
    ("09_eye", "eye", "Œil du dragon", "Chance de critique.", "stat", "crit_chance", False, 0.03, 0.85, 5, 1, 8, 1.6),
    ("10_rack", "rack", "Râtelier", "Un emplacement d'arme en plus.", "slots", "", False, 1.0, 1.0, 2, 1, 40, 2.5),
]
for f, uid, name, desc, eff, stat, mult, value, decay, max_level, cur, cost, growth in UPGRADES:
    lines = ['[gd_resource type="Resource" script_class="LairUpgradeData" load_steps=2 format=3]', "",
             '[ext_resource type="Script" path="res://scripts/resources/lair_upgrade_data.gd" id="1"]', "",
             "[resource]", 'script = ExtResource("1")', 'id = &"%s"' % uid, 'display_name = "%s"' % name,
             'description = "%s"' % desc, "effect = %d" % EFFECT[eff]]
    if stat:
        lines.append('stat = &"%s"' % stat)
    if mult:
        lines.append("as_multiplier = true")
    lines += ["value = %r" % value, "decay = %r" % decay, "max_level = %d" % max_level, "currency = %d" % cur,
              "base_cost = %d" % cost, "cost_growth = %r" % growth]
    open("data/lair/upgrades/%s.tres" % f, "w").write("\n".join(lines) + "\n")
