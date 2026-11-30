#!/usr/bin/env python3
"""Génère les PLACEHOLDER_ de P4 (tour, donjons, quêtes, boutique, onboarding) et inscrit
les identifiants au registre d'assets s'ils n'y sont pas encore.

Usage : python3 tools/gen_p4_placeholders.py   (depuis la racine du projet)
"""
import json, os, random
from PIL import Image, ImageDraw, ImageFilter
from gen_battle_placeholders import P, save, icon_frame, sym, shade, poly, glow_dot, mix, CYAN, GOLD, VIOLET, PINK, NIGHT, INDIGO, ICE

# id -> (chemin, note)
ASSETS = {
    "UI-17": ("res://assets/ui/icons/ui_17_tower.png", "hors annexe : icône Tour infinie"),
    "UI-18": ("res://assets/ui/icons/ui_18_dungeons.png", "hors annexe : icône Donjons"),
    "UI-19": ("res://assets/ui/icons/ui_19_quests.png", "hors annexe : icône Quêtes"),
    "UI-20": ("res://assets/ui/icons/ui_20_lock.png", "hors annexe : cadenas (fonction verrouillée)"),
    "UI-21": ("res://assets/ui/icons/ui_21_tutorial_hand.png", "hors annexe : main du tutoriel"),
    "UI-22": ("res://assets/ui/icons/ui_22_activity_chest.png", "hors annexe : coffre d'activité"),
    "UI-23": ("res://assets/ui/icons/ui_23_ad_reward.png", "hors annexe : pub récompensée"),
    "UI-24": ("res://assets/ui/frames/ui_24_tower_art.png", "hors annexe : illustration de la Tour (écran Tour)"),
    "DG-01": ("res://assets/ui/modes/dg_01_gold_vault.png", "hors annexe : carte du donjon de l'or"),
    "DG-02": ("res://assets/ui/modes/dg_02_lore_archive.png", "hors annexe : carte du donjon du savoir"),
    "DG-03": ("res://assets/ui/modes/dg_03_rune_forge.png", "hors annexe : carte du donjon de la forge"),
    "SHOP-01": ("res://assets/icons/shop/shop_01_gems_s.png", "hors annexe : pack de gemmes S"),
    "SHOP-02": ("res://assets/icons/shop/shop_02_gems_m.png", "hors annexe : pack de gemmes M"),
    "SHOP-03": ("res://assets/icons/shop/shop_03_gems_l.png", "hors annexe : pack de gemmes L"),
    "SHOP-04": ("res://assets/icons/shop/shop_04_gems_xl.png", "hors annexe : pack de gemmes XL"),
    "SHOP-05": ("res://assets/icons/shop/shop_05_starter.png", "hors annexe : pack de bienvenue"),
    "SHOP-06": ("res://assets/icons/shop/shop_06_vigil_week.png", "hors annexe : offre limitée"),
    "IT-18": ("res://assets/icons/items/it_18_scroll_beginner.png", "hors annexe : parchemin novice"),
}


def rel(res_path):
    return res_path.replace("res://", "")


def icon(kind, color, size=256, round_=False):
    ic = icon_frame(size, round_)
    ic.alpha_composite(sym(kind, size, color))
    return ic


def tower_icon(size=256):
    img = icon_frame(size)
    body = shade(poly(size, size, [(0.38, 0.86), (0.42, 0.3), (0.5, 0.14), (0.58, 0.3), (0.62, 0.86)]), (150, 140, 230), (50, 40, 120))
    img.alpha_composite(body)
    return glow_dot(img, (size // 2, int(size * 0.2)), size // 20, CYAN)


def lock_icon(size=256):
    img = Image.new("RGBA", (size, size)); d = ImageDraw.Draw(img)
    d.arc([size * .3, size * .14, size * .7, size * .6], 180, 360, fill=ICE + (255,), width=size // 12)
    d.rounded_rectangle([size * .22, size * .42, size * .78, size * .88], size // 14, fill=INDIGO + (255,), outline=GOLD + (255,), width=size // 24)
    d.ellipse([size * .45, size * .55, size * .55, size * .65], fill=GOLD + (255,))
    return img


def hand_icon(size=256):
    m = poly(size, size, [(0.42, 0.04), (0.56, 0.04), (0.58, 0.42), (0.86, 0.5), (0.84, 0.86), (0.4, 0.96), (0.2, 0.62), (0.3, 0.52), (0.42, 0.6)])
    return shade(m, (255, 250, 240), (220, 200, 255), rim=PINK, rim_strength=0.6)


def chest_icon(size=256, color=GOLD):
    img = icon_frame(size, True); d = ImageDraw.Draw(img)
    d.rounded_rectangle([size * .2, size * .4, size * .8, size * .78], 10, fill=(90, 60, 140, 255), outline=color + (255,), width=6)
    d.pieslice([size * .2, size * .22, size * .8, size * .58], 180, 360, fill=(120, 80, 180, 255), outline=color + (255,), width=6)
    d.rectangle([size * .46, size * .44, size * .54, size * .56], fill=color + (255,))
    return img


def card(kind, color, w=768, h=432):
    g = random.Random(kind)
    img = Image.new("RGBA", (w, h), NIGHT + (255,)); d = ImageDraw.Draw(img)
    for i in range(40):
        d.ellipse([w / 2 - 600 + i * 15, h * 0.6 - 600 + i * 15, w / 2 + 600 - i * 15, h * 0.6 + 600 - i * 15], fill=mix(NIGHT, color, i / 90) + (255,))
    for _ in range(120):
        x, y = g.randrange(w), g.randrange(h); d.point((x, y), fill=ICE + (g.randint(80, 220),))
    big = sym(kind, 300, color)
    img.alpha_composite(big, (w // 2 - 150, h // 2 - 150))
    d = ImageDraw.Draw(img); d.rounded_rectangle([6, 6, w - 6, h - 6], 28, outline=GOLD + (255,), width=8)
    return img


def tower_art(w=768, h=1024):
    img = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(img)
    for i in range(12):
        y0 = h - 60 - i * 78; wd = 300 - i * 16
        d.rectangle([w / 2 - wd / 2, y0 - 78, w / 2 + wd / 2, y0], fill=mix(INDIGO, VIOLET, i / 14) + (255,), outline=(8, 8, 20, 255), width=4)
        for k in (-1, 1):
            d.rectangle([w / 2 + k * wd / 4 - 12, y0 - 56, w / 2 + k * wd / 4 + 12, y0 - 20], fill=GOLD + (200,))
    d.polygon([(w / 2 - 110, 130), (w / 2, 10), (w / 2 + 110, 130)], fill=VIOLET + (255,))
    return glow_dot(img, (w // 2, 40), 22, CYAN)


def gems_icon(n, size=256):
    img = icon_frame(size); g = random.Random(n)
    for i in range(n):
        s = int(size * (0.5 - 0.06 * min(i, 4)))
        x = int(size / 2 - s / 2 + g.randint(-size // 6, size // 6) * (i > 0)); y = int(size / 2 - s / 2 + g.randint(-size // 8, size // 6) * (i > 0))
        img.alpha_composite(sym("crystal", s, (230, 120, 255)), (x, y))
    return img


if __name__ == "__main__":
    reg_path = P("data/assets/asset_registry.json")
    reg = json.load(open(reg_path))
    for aid, (path, note) in ASSETS.items():
        reg["assets"].setdefault(aid, {"path": path, "phase": "P4", "note": note})
    with open(reg_path, "w") as f:
        json.dump(reg, f, indent=2, ensure_ascii=False); f.write("\n")
    out = {
        "UI-17": tower_icon(), "UI-18": icon("blade", (255, 170, 90)), "UI-19": icon("scroll", CYAN), "UI-20": lock_icon(),
        "UI-21": hand_icon(), "UI-22": chest_icon(), "UI-23": icon("stars", PINK, round_=True), "UI-24": tower_art(),
        "DG-01": card("sun", GOLD), "DG-02": card("eye", CYAN), "DG-03": card("mace", (255, 122, 61)),
        "SHOP-01": gems_icon(1), "SHOP-02": gems_icon(2), "SHOP-03": gems_icon(4), "SHOP-04": gems_icon(6),
        "SHOP-05": chest_icon(color=CYAN), "SHOP-06": chest_icon(color=PINK),
        "IT-18": icon("scroll", PINK, round_=True),
    }
    for aid, img in out.items():
        save(img, rel(ASSETS[aid][0]))
    print("Placeholders P4 générés : %d" % len(out))
