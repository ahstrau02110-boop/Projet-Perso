# Génère les espèces (data/species) et leurs sprites recolorés à partir du chibi de feu.
# Usage ponctuel : python3 tools/gen_species.py
import re

SRC = "assets/sprites/dragons/fire.svg"
# Couleurs du sprite de feu → rôle.
ROLES = {"#E8453C": "body", "#FF6F61": "snout", "#FF9A5C": "wing", "#FFB347": "horn",
         "#FFD54A": "gem", "#7A1E2B": "outline", "#FFD9A8": "belly", "#F2B677": "belly_line"}
SPECIES = [
    # id, nom, couleur (Godot), arme de départ, description, modificateurs (stat, ajout, multiplicateur), palette
    ("ice", "Dragon de glace", "0.36, 0.75, 0.92", "frost_breath", "Glace : +15 % dégâts de glace, +1 armure.",
     [("damage_glace", 0.15, 1.0), ("armor", 1.0, 1.0)],
     {"body": "#5BC0EB", "snout": "#7FD3F5", "wing": "#B8E8FF", "horn": "#E6F7FF", "gem": "#A8E6FF", "outline": "#1F3F6B", "belly": "#EAF8FF", "belly_line": "#B9DDF0"}),
    ("lightning", "Dragon de foudre", "1, 0.79, 0.24", "chain_lightning", "Foudre : +15 % dégâts de foudre, +10 % vitesse.",
     [("damage_foudre", 0.15, 1.0), ("move_speed", 0.0, 1.1)],
     {"body": "#FFC93C", "snout": "#FFD866", "wing": "#8C7CF8", "horn": "#5B4BD6", "gem": "#FFFFFF", "outline": "#5A3A0A", "belly": "#FFF3C4", "belly_line": "#F0D27A"}),
    ("poison", "Dragon de poison", "0.48, 0.75, 0.26", "toxic_spit", "Poison : +15 % dégâts de poison, régénère 0,3 PV/s.",
     [("damage_poison", 0.15, 1.0), ("hp_regen", 0.3, 1.0)],
     {"body": "#7BC043", "snout": "#95D35F", "wing": "#B57EDC", "horn": "#8E44AD", "gem": "#D7F06B", "outline": "#2D4A14", "belly": "#E8F5C8", "belly_line": "#BFD98F"}),
    ("rock", "Dragon de roche", "0.63, 0.51, 0.43", "rockfall", "Roche : +15 % dégâts de roche, +5 PV max, −10 % vitesse.",
     [("damage_roche", 0.15, 1.0), ("max_hp", 5.0, 1.0), ("move_speed", 0.0, 0.9)],
     {"body": "#A0826D", "snout": "#B89A85", "wing": "#7D8B99", "horn": "#D9C9A8", "gem": "#E3B04B", "outline": "#3E2A1E", "belly": "#EADFCB", "belly_line": "#C9B79A"}),
    ("light", "Dragon de lumière", "1, 0.95, 0.76", "sun_ray", "Lumière : +15 % dégâts de lumière, +5 % critique.",
     [("damage_lumiere", 0.15, 1.0), ("crit_chance", 0.05, 1.0)],
     {"body": "#FFF1C1", "snout": "#FFE08A", "wing": "#FFD54A", "horn": "#FFFFFF", "gem": "#FFB300", "outline": "#8A5A00", "belly": "#FFFFFF", "belly_line": "#F3DFA0"}),
]

src = open(SRC).read()
for sid, name, color, weapon, desc, mods, palette in SPECIES:
    svg = re.sub(r"#[0-9A-Fa-f]{6}", lambda m: palette.get(ROLES.get(m.group(0).upper(), ""), m.group(0)), src)
    open("assets/sprites/dragons/%s.svg" % sid, "w").write(svg)
    params = open(SRC + ".import").read().split("[params]")[1]
    open("assets/sprites/dragons/%s.svg.import" % sid, "w").write(
        '[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\n\n[params]' + params)
    subs, ids = [], []
    for i, (stat, flat, mult) in enumerate(mods):
        subs.append('[sub_resource type="Resource" id="mod_%d"]\nscript = ExtResource("4")\nstat = &"%s"\nflat = %r\nmultiplier = %r\n' % (i, stat, flat, mult))
        ids.append('SubResource("mod_%d")' % i)
    out = ['[gd_resource type="Resource" script_class="SpeciesData" load_steps=%d format=3]' % (5 + len(subs)), "",
           '[ext_resource type="Script" path="res://scripts/resources/species_data.gd" id="1"]',
           '[ext_resource type="Resource" path="res://data/weapons/%s.tres" id="2"]' % weapon,
           '[ext_resource type="Texture2D" path="res://assets/sprites/dragons/%s.svg" id="3"]' % sid,
           '[ext_resource type="Script" path="res://scripts/resources/stat_modifier.gd" id="4"]', ""] + subs + [
           "[resource]", 'script = ExtResource("1")', 'id = &"%s"' % sid, 'display_name = "%s"' % name,
           'starting_weapon = ExtResource("2")', "base_stats = {}",
           'passive_modifiers = Array[ExtResource("4")]([%s])' % ", ".join(ids),
           'description = "%s"' % desc, 'texture = ExtResource("3")', "color = Color(%s, 1)" % color]
    open("data/species/%s.tres" % sid, "w").write("\n".join(out) + "\n")
