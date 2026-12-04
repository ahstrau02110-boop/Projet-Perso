# Génère des .tres d'armes (WeaponData) à partir d'un dictionnaire. Usage ponctuel.
import sys

def val(v):
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, str) and v.startswith("&"): return '&"%s"' % v[1:]
    if isinstance(v, str) and v.startswith("Color"): return v
    if isinstance(v, str): return '"%s"' % v
    if isinstance(v, list): return 'PackedStringArray(%s)' % ", ".join('"%s"' % x for x in v)
    return repr(float(v)) if isinstance(v, float) else str(v)

def write(path, fields, scene, status=None):
    ext = ['[ext_resource type="Script" path="res://scripts/resources/weapon_data.gd" id="1"]',
           '[ext_resource type="PackedScene" path="res://scenes/weapons/%s.tscn" id="2"]' % scene]
    if status:
        ext.append('[ext_resource type="Resource" path="res://data/statuses/%s.tres" id="3"]' % status)
    out = ['[gd_resource type="Resource" script_class="WeaponData" load_steps=%d format=3]' % (len(ext) + 1), ""]
    out += ext + ["", "[resource]", 'script = ExtResource("1")']
    for k, v in fields.items():
        out.append("%s = %s" % (k, val(v)))
        if k == "tags":
            out.append('weapon_scene = ExtResource("2")')
    if status:
        out.append('status = ExtResource("3")')
    open(path, "w").write("\n".join(out) + "\n")
