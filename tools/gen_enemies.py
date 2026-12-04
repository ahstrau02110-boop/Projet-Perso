# Génère des .tres d'ennemis (EnemyData + attaques en sous-ressources). Usage ponctuel.

def val(v):
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, str) and v.startswith("&"): return '&"%s"' % v[1:]
    if isinstance(v, str) and (v.startswith("Color") or v.startswith("ExtResource")): return v
    if isinstance(v, str): return '"%s"' % v
    return repr(float(v)) if isinstance(v, float) else str(v)

KINDS = {"projectile": 0, "zone": 1, "charge": 2, "summon": 3, "gaze": 4}

def write(path, fields, attacks=()):
    ext = ['[ext_resource type="Script" path="res://scripts/resources/enemy_data.gd" id="1"]']
    if attacks:
        ext.append('[ext_resource type="Script" path="res://scripts/resources/enemy_attack_data.gd" id="2"]')
    summons = {}
    subs = []
    ids = []
    for i, attack in enumerate(attacks):
        attack = dict(attack)
        lines = ['[sub_resource type="Resource" id="attack_%d"]' % i, 'script = ExtResource("2")', "kind = %d" % KINDS[attack.pop("kind")]]
        summon = attack.pop("summon", None)
        for k, v in attack.items():
            lines.append("%s = %s" % (k, val(v)))
        if summon:
            if summon not in summons:
                summons[summon] = "s_%s" % summon
                ext.append('[ext_resource type="Resource" path="res://data/enemies/%s.tres" id="s_%s"]' % (summon, summon))
            lines.append('summon = ExtResource("s_%s")' % summon)
        subs.append("\n".join(lines) + "\n")
        ids.append('SubResource("attack_%d")' % i)
    out = ['[gd_resource type="Resource" script_class="EnemyData" load_steps=%d format=3]' % (len(ext) + len(subs) + 1), ""]
    out += ext + [""] + subs + ["[resource]", 'script = ExtResource("1")']
    for k, v in fields.items():
        out.append("%s = %s" % (k, val(v)))
    if attacks:
        out.append('attacks = Array[ExtResource("2")]([%s])' % ", ".join(ids))
    open(path, "w").write("\n".join(out) + "\n")
