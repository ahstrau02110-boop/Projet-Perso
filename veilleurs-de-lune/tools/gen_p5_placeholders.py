#!/usr/bin/env python3
"""PLACEHOLDER_ de P5 (arène, guilde) + inscription au registre. Usage : cd tools && python3 gen_p5_placeholders.py"""
import json
from PIL import ImageDraw
from gen_battle_placeholders import P, save, icon_frame, sym, shade, poly, GOLD, CYAN, VIOLET, INDIGO

ASSETS = {
    "UI-25": ("res://assets/ui/icons/ui_25_arena.png", "hors annexe : icône Arène (épées croisées sur bouclier)"),
    "UI-26": ("res://assets/ui/icons/ui_26_guild_crest.png", "hors annexe : blason de guilde (en-tête de l'écran Guilde)"),
}

if __name__ == "__main__":
    reg = json.load(open(P("data/assets/asset_registry.json")))
    for aid, (path, note) in ASSETS.items():
        reg["assets"].setdefault(aid, {"path": path, "phase": "P5", "note": note})
    with open(P("data/assets/asset_registry.json"), "w") as f:
        json.dump(reg, f, indent=2, ensure_ascii=False); f.write("\n")
    arena = icon_frame(256)
    arena.alpha_composite(sym("shield", 256, VIOLET))
    arena.alpha_composite(sym("blade", 200, GOLD), (28, 28))
    save(arena, "assets/ui/icons/ui_25_arena.png")
    crest = shade(poly(256, 256, [(0.15, 0.1), (0.85, 0.1), (0.85, 0.55), (0.5, 0.95), (0.15, 0.55)]), (90, 80, 200), (30, 30, 80), rim=GOLD, rim_strength=0.9)
    crest.alpha_composite(sym("crescent", 160, CYAN), (48, 40))
    save(crest, "assets/ui/icons/ui_26_guild_crest.png")
    print("Placeholders P5 générés : 2")
