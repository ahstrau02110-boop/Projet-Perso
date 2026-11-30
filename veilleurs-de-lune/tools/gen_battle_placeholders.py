#!/usr/bin/env python3
"""Génère les PLACEHOLDER_ de P1 : pièces de squelette (héros, ennemis, boss), décors de combat,
icônes de compétences (SK) et de statuts (ST). Lit data/rigs/*.json pour la taille et le pivot
de chaque pièce, afin que les placeholders soient interchangeables avec les assets finaux.

Usage : python3 tools/gen_battle_placeholders.py   (depuis la racine du projet)
"""
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *p: os.path.join(ROOT, *p)
CYAN = (46, 230, 214); GOLD = (255, 211, 107); VIOLET = (124, 92, 255); PINK = (255, 106, 213)
NIGHT = (14, 16, 32); INDIGO = (28, 33, 64); ICE = (232, 236, 255)

def save(img, rel):
    d, f = os.path.split(P(rel)); os.makedirs(d, exist_ok=True)
    img.save(os.path.join(d, "PLACEHOLDER_" + f), optimize=True)

def mix(a, b, t): return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))

def shade(mask, top, bottom, rim=CYAN, rim_strength=0.55, outline=(8, 8, 20)):
    """Remplit un masque L : dégradé vertical + lumière en haut à gauche + liseré cyan + contour sombre."""
    w, h = mask.size
    y = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    x = np.linspace(0, 1, w)[None, :] * np.ones((h, 1))
    t = np.clip(y * 0.8 + x * 0.35, 0, 1)
    col = np.array(top, np.float32) * (1 - t[..., None]) + np.array(bottom, np.float32) * t[..., None]
    m = np.asarray(mask, np.float32) / 255
    # liseré : bord du masque côté haut-gauche
    sh = np.zeros_like(m); sh[3:, 3:] = m[:-3, :-3]
    edge = np.clip(m - sh, 0, 1)
    col += np.array(rim, np.float32) * edge[..., None] * rim_strength * 255 / 255
    # contour
    dil = np.asarray(mask.filter(ImageFilter.MaxFilter(5)), np.float32) / 255
    ring = np.clip(dil - m, 0, 1)
    out = np.zeros((h, w, 4), np.float32)
    out[..., :3] = col * m[..., None] + np.array(outline, np.float32) * ring[..., None]
    out[..., 3] = np.clip(m + ring, 0, 1) * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

def capsule(w, h, pad=4):
    m = Image.new("L", (w, h)); ImageDraw.Draw(m).rounded_rectangle([pad, pad, w - pad, h - pad], min(w, h) // 2 - pad, fill=255); return m

def ellipse(w, h, pad=4):
    m = Image.new("L", (w, h)); ImageDraw.Draw(m).ellipse([pad, pad, w - pad, h - pad], fill=255); return m

def poly(w, h, pts):
    m = Image.new("L", (w, h)); ImageDraw.Draw(m).polygon([(x * w, y * h) for x, y in pts], fill=255); return m

def glow_dot(img, xy, r, color):
    g = Image.new("RGBA", img.size); d = ImageDraw.Draw(g)
    d.ellipse([xy[0] - r * 2.2, xy[1] - r * 2.2, xy[0] + r * 2.2, xy[1] + r * 2.2], fill=color + (90,))
    g = g.filter(ImageFilter.GaussianBlur(r)); d = ImageDraw.Draw(g)
    d.ellipse([xy[0] - r, xy[1] - r, xy[0] + r, xy[1] + r], fill=(255, 255, 255, 255))
    return Image.alpha_composite(img, g)

# ---------------------------------------------------------------- apparence par unité
LOOKS = {
 "selene": dict(main=(52, 48, 120), sec=(30, 30, 80), skin=(226, 214, 236), accent=CYAN, hair=(210, 214, 240), hood=True, weapon="staff_orb"),
 "orme": dict(main=(84, 70, 48), sec=(46, 74, 44), skin=(150, 120, 90), accent=(120, 230, 120), hair=(60, 90, 50), hood=False, weapon="shield", bulky=True),
 "cendre": dict(main=(60, 34, 40), sec=(30, 20, 26), skin=(214, 180, 160), accent=(255, 122, 61), hair=(40, 26, 30), hood=True, weapon="blades"),
 "aurele": dict(main=(236, 220, 200), sec=(255, 170, 200), skin=(240, 210, 180), accent=GOLD, hair=(255, 220, 140), hood=False, weapon="sun_staff"),
 "spectral_warrior": dict(main=(70, 80, 150), sec=(40, 44, 96), skin=(150, 200, 230), accent=CYAN, hair=(90, 110, 180), hood=False, weapon="sword", ghost=True),
 "mist_specter": dict(main=(110, 120, 190), sec=(60, 64, 130), skin=(190, 210, 255), accent=CYAN, weapon=None, ghost=True),
 "phantom_sorcerer": dict(main=(70, 40, 120), sec=(40, 24, 80), skin=(180, 170, 230), accent=PINK, weapon="staff_orb", ghost=True),
 "ruin_golem": dict(main=(92, 88, 120), sec=(60, 58, 88), accent=CYAN, extra="rubble"),
 "cracked_gargoyle": dict(main=(80, 70, 90), sec=(50, 44, 60), accent=(255, 122, 61), extra="wings"),
 "arch_guardian": dict(main=(84, 78, 120), sec=(50, 46, 80), accent=CYAN, extra="rubble", cracks=VIOLET),
 "arch_guardian_enraged": dict(main=(96, 60, 120), sec=(60, 30, 80), accent=PINK, extra="rubble", cracks=PINK),
 "shadow_wolf": dict(main=(40, 40, 80), sec=(22, 22, 50), accent=CYAN),
 "neree": dict(main=(30, 70, 110), sec=(16, 36, 70), skin=(200, 225, 240), accent=CYAN, hair=(120, 220, 230), hood=False, weapon="staff_orb"),
 "sorbe": dict(main=(60, 90, 50), sec=(36, 56, 30), skin=(220, 190, 160), accent=(150, 240, 120), hair=(110, 70, 40), hood=True, weapon="sword"),
 "ysolde": dict(main=(40, 90, 120), sec=(24, 50, 80), skin=(230, 215, 225), accent=(140, 230, 255), hair=(220, 230, 255), hood=False, weapon="staff_orb"),
 "brann": dict(main=(110, 60, 40), sec=(60, 30, 24), skin=(200, 150, 120), accent=(255, 140, 60), hair=(60, 30, 20), hood=False, weapon="shield", bulky=True),
 "lys": dict(main=(240, 220, 180), sec=(200, 150, 90), skin=(240, 205, 175), accent=GOLD, hair=(255, 230, 160), hood=False, weapon="sword"),
 "corvin": dict(main=(34, 30, 56), sec=(16, 14, 30), skin=(200, 190, 210), accent=VIOLET, hair=(20, 20, 30), hood=True, weapon="blades"),
 "tilde": dict(main=(90, 120, 70), sec=(140, 110, 70), skin=(235, 200, 170), accent=(150, 240, 120), hair=(170, 110, 60), hood=False, weapon="staff_orb"),
 "garo": dict(main=(130, 70, 40), sec=(80, 50, 30), skin=(210, 160, 120), accent=(255, 122, 61), hair=(90, 40, 20), hood=False, weapon="blades"),
 "gargoyle_matriarch": dict(main=(96, 80, 96), sec=(60, 48, 64), accent=(255, 122, 61), extra="wings", cracks=(255, 122, 61)),
 "gargoyle_matriarch_enraged": dict(main=(120, 60, 60), sec=(70, 30, 34), accent=(255, 80, 40), extra="wings", cracks=(255, 200, 80)),
}

def part_image(name, size, look, rig_id):
    w, h = size
    m, s, a = look["main"], look["sec"], look["accent"]
    img = Image.new("RGBA", (w, h))
    if name == "torso":
        if rig_id == "beast":
            img = shade(ellipse(w, h), mix(m, ICE, 0.15), s)
            d = ImageDraw.Draw(img); d.arc([w * 0.15, h * 0.1, w * 0.85, h * 0.7], 200, 340, fill=a + (200,), width=3)
        elif rig_id == "golem":
            img = shade(poly(w, h, [(0.1, 0.05), (0.9, 0.05), (1, 0.45), (0.8, 1), (0.2, 1), (0, 0.45)]), mix(m, ICE, 0.12), s)
            d = ImageDraw.Draw(img)
            cr = look.get("cracks", a)
            for k in range(5):
                x0 = w * (0.25 + 0.12 * k); d.line([x0, h * 0.2, x0 + 14, h * 0.45, x0 - 6, h * 0.7], fill=cr + (255,), width=4)
            img = glow_dot(img, (w / 2, h * 0.38), 12, look.get("cracks", a))
        elif rig_id == "floater":
            img = shade(poly(w, h, [(0.3, 0), (0.7, 0), (0.95, 0.75), (0.8, 1), (0.6, 0.85), (0.5, 1), (0.4, 0.85), (0.2, 1), (0.05, 0.75)]), m, s, rim_strength=0.8)
        else:
            k = 0.06 if look.get("bulky") else 0.14
            img = shade(poly(w, h, [(k, 0.02), (1 - k, 0.02), (0.92, 0.6), (0.85, 1), (0.15, 1), (0.08, 0.6)]), m, s)
            d = ImageDraw.Draw(img)
            d.rectangle([w * 0.12, h * 0.62, w * 0.88, h * 0.7], fill=mix(s, GOLD, 0.6) + (255,))
            d.line([w / 2, h * 0.05, w / 2, h * 0.6], fill=a + (160,), width=3)
            if look.get("bulky"):
                for k2 in range(4):
                    d.arc([w * 0.1, h * (0.1 + 0.12 * k2), w * 0.9, h * (0.3 + 0.12 * k2)], 20, 160, fill=(40, 30, 20, 200), width=3)
    elif name == "head":
        if rig_id == "beast":
            img = shade(poly(w, h, [(0.15, 0.25), (0.25, 0), (0.38, 0.2), (0.62, 0.2), (0.75, 0), (0.85, 0.25), (0.9, 0.6), (0.5, 1), (0.1, 0.6)]), mix(m, ICE, 0.1), s)
        elif rig_id == "golem":
            img = shade(poly(w, h, [(0.15, 0.1), (0.85, 0.1), (1, 0.6), (0.8, 1), (0.2, 1), (0, 0.6)]), mix(m, ICE, 0.15), s)
        else:
            skin = look.get("skin", m)
            img = shade(ellipse(w, int(h * 0.92)).resize((w, h)), mix(skin, ICE, 0.1), mix(skin, NIGHT, 0.25))
            d = ImageDraw.Draw(img)
            if look.get("hood"):
                hood = shade(poly(w, h, [(0.5, 0), (0.95, 0.35), (1, 0.95), (0.82, 0.95), (0.78, 0.45), (0.5, 0.3), (0.22, 0.45), (0.18, 0.95), (0, 0.95), (0.05, 0.35)]), look["main"], look["sec"])
                img = Image.alpha_composite(img, hood)
            elif "hair" in look:
                hair = shade(poly(w, h, [(0.1, 0.45), (0.15, 0.12), (0.5, 0.02), (0.85, 0.12), (0.92, 0.5), (0.75, 0.28), (0.5, 0.22), (0.25, 0.28)]), look["hair"], mix(look["hair"], NIGHT, 0.3))
                img = Image.alpha_composite(img, hair)
            if look.get("ghost"):
                arr = np.asarray(img).copy(); arr[..., 3] = (arr[..., 3] * 0.9).astype(np.uint8); img = Image.fromarray(arr, "RGBA")
    elif name == "eyes":
        for x in (w * 0.25, w * 0.75):
            img = glow_dot(img, (x, h / 2), max(3, h // 3), look["accent"])
    elif name.startswith("arm"):
        if rig_id == "golem":
            img = shade(poly(w, h, [(0.2, 0), (0.8, 0), (0.95, 0.7), (1, 1), (0, 1), (0.05, 0.7)]), mix(m, ICE, 0.1), s)
            d = ImageDraw.Draw(img); d.line([w * 0.3, h * 0.4, w * 0.6, h * 0.55, w * 0.4, h * 0.8], fill=look.get("cracks", a) + (255,), width=4)
        else:
            img = shade(capsule(w, h), m, s)
            d = ImageDraw.Draw(img); d.ellipse([w * 0.15, h * 0.8, w * 0.85, h * 0.98], fill=mix(look.get("skin", m), ICE, 0.1) + (255,))
    elif name.startswith("leg"):
        if rig_id == "beast":
            img = shade(capsule(w, h), s, NIGHT)
            d = ImageDraw.Draw(img); d.ellipse([0, h * 0.78, w, h], fill=(10, 10, 24, 255))
        else:
            img = shade(capsule(w, h), mix(s, NIGHT, 0.2), NIGHT)
            d = ImageDraw.Draw(img); d.rounded_rectangle([0, h * 0.72, w, h], 8, fill=mix(s, GOLD, 0.25) + (255,))
    elif name == "cape":
        if look.get("extra") == "wings":
            img = shade(poly(w, h, [(0.5, 0.75), (0.25, 0.2), (0, 0), (0.05, 0.6), (0.3, 0.9), (0.5, 1), (0.7, 0.9), (0.95, 0.6), (1, 0), (0.75, 0.2)]), mix(m, NIGHT, 0.2), NIGHT)
        elif look.get("extra") == "rubble":
            img = Image.new("RGBA", (w, h)); g = random.Random(w)
            for _ in range(14):
                x, y, r = g.uniform(0.1, 0.9) * w, g.uniform(0.15, 0.85) * h, g.uniform(10, 26)
                rock = shade(ellipse(int(r * 2), int(r * 2)), mix(m, ICE, 0.1), s)
                img.alpha_composite(rock, (int(x - r), int(y - r)))
            img = glow_dot(img, (w * 0.2, h * 0.3), 6, look.get("cracks", a)); img = glow_dot(img, (w * 0.8, h * 0.4), 6, look.get("cracks", a))
        elif rig_id == "floater":
            img = shade(poly(w, h, [(0.35, 0), (0.65, 0), (1, 0.7), (0.85, 1), (0.65, 0.8), (0.5, 1), (0.35, 0.8), (0.15, 1), (0, 0.7)]), mix(m, ICE, 0.05), s, rim_strength=0.9)
            arr = np.asarray(img).copy(); arr[..., 3] = (arr[..., 3] * 0.6).astype(np.uint8); img = Image.fromarray(arr, "RGBA")
        else:
            img = shade(poly(w, h, [(0.3, 0), (0.7, 0), (0.95, 0.95), (0.5, 1), (0.05, 0.95)]), look["sec"], mix(look["sec"], NIGHT, 0.5))
    elif name == "tail":
        img = shade(poly(w, h, [(1, 0.6), (0.6, 0.2), (0.2, 0), (0, 0.3), (0.35, 0.55), (0.7, 1)]), m, s)
    elif name == "weapon":
        kind = look.get("weapon")
        d = ImageDraw.Draw(img)
        if kind in ("staff_orb", "sun_staff"):
            d.rounded_rectangle([w * 0.38, h * 0.18, w * 0.62, h], 5, fill=(90, 70, 50, 255), outline=(20, 14, 10, 255))
            c = CYAN if kind == "staff_orb" else GOLD
            img = glow_dot(img, (w / 2, h * 0.1), w * 0.36, c if kind == "staff_orb" else GOLD)
            if kind == "sun_staff":
                d = ImageDraw.Draw(img)
                for k in range(8):
                    an = k * math.tau / 8
                    d.line([w / 2, h * 0.1, w / 2 + math.cos(an) * w * 0.5, h * 0.1 + math.sin(an) * w * 0.5], fill=GOLD + (220,), width=3)
        elif kind == "shield":
            sh = shade(poly(w, h, [(0, 0.05), (1, 0.05), (1, 0.55), (0.5, 0.8), (0, 0.55)]), (90, 70, 40), (50, 40, 24))
            img = Image.alpha_composite(img, sh); d = ImageDraw.Draw(img)
            d.line([w / 2, h * 0.12, w / 2, h * 0.6], fill=(120, 230, 120, 255), width=4)
        elif kind == "blades":
            img = shade(poly(w, h, [(0.5, 0), (0.85, 0.65), (0.6, 0.72), (0.6, 1), (0.4, 1), (0.4, 0.72), (0.15, 0.65)]), (255, 160, 80), (180, 50, 30), rim=GOLD)
        elif kind == "sword":
            img = shade(poly(w, h, [(0.5, 0), (0.75, 0.15), (0.7, 0.68), (1, 0.7), (1, 0.76), (0.6, 0.76), (0.6, 1), (0.4, 1), (0.4, 0.76), (0, 0.76), (0, 0.7), (0.3, 0.68), (0.25, 0.15)]), (170, 190, 240), (80, 90, 160))
    return img

def gen_unit(unit_id, rig, look, out_dir):
    for p in rig["parts"]:
        img = part_image(p["name"], tuple(p["size"]), look, rig["id"])
        save(img, f"{out_dir}/{p['name']}.png")
    # image d'ensemble (HERO-B / EN / BOSS) : composition approximative des pièces
    bones = {b["name"]: b for b in rig["bones"]}
    def world(bn):
        b = bones.get(bn); x, y = 0, 0
        while b:
            x += b["pos"][0]; y += b["pos"][1]; b = bones.get(b.get("parent", ""))
        return x, y
    W, H = 420, 520; sheet = Image.new("RGBA", (W, H))
    for p in sorted(rig["parts"], key=lambda p: p["z"]):
        bx, by = world(p["bone"])
        im = Image.open(P(f"{out_dir}/PLACEHOLDER_{p['name']}.png"))
        sheet.alpha_composite(im, (int(W / 2 + bx - p["pivot"][0]), int(H - 20 + by - p["pivot"][1] - rig.get("hover", 0))))
    return sheet

# ---------------------------------------------------------------- décors de combat
def noise(w, h, scale, seed):
    g = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0; s = scale
    for _ in range(4):
        sm = g.random((max(2, h // s), max(2, w // s))).astype(np.float32)
        acc += np.asarray(Image.fromarray((sm * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * amp
        tot += amp; amp *= 0.5; s = max(2, s // 2)
    return acc / tot

def battle_bg(kind, rel):
    W, H = 1080, 1920
    y = np.linspace(0, 1, H)[:, None] * np.ones((1, W))
    sky = np.array((44, 26, 96), np.float32) * (1 - y[..., None]) + np.array(NIGHT, np.float32) * y[..., None]
    img = Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8)).convert("RGBA")
    d = ImageDraw.Draw(img); g = random.Random(kind)
    for _ in range(500):
        x, yy = g.randrange(W), g.randrange(int(H * 0.3)); r = g.choice([0.7, 1, 1.5])
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=ICE + (g.randint(120, 255),))
    img = glow_dot(img, (W * 0.22, H * 0.09), 90, (220, 220, 255))
    # horizon
    hz = H * 0.3
    if kind == "forest":
        for k in range(60):
            x = g.uniform(-40, W + 40); hh = g.uniform(160, 380); c = mix(INDIGO, NIGHT, g.uniform(0, 0.6))
            d = ImageDraw.Draw(img); d.polygon([(x, hz - hh), (x - hh * 0.22, hz + 20), (x + hh * 0.22, hz + 20)], fill=c + (255,))
    elif kind == "ruins":
        d = ImageDraw.Draw(img)
        for x, hh in ((120, 300), (300, 200), (W - 140, 340), (W - 330, 180)):
            d.rectangle([x - 50, hz - hh, x + 50, hz + 20], fill=(52, 50, 92, 255))
        d.arc([W * 0.3, hz - 420, W * 0.7, hz + 60], 180, 360, fill=(52, 50, 92, 255), width=60)
    else:
        d = ImageDraw.Draw(img); d.rectangle([0, hz - 30, W, hz + 20], fill=(30, 34, 80, 255))
    # sol de combat : plat et lisible dans le tiers central
    ground = np.zeros((H, W, 4), np.float32)
    t = np.clip((y - 0.3) / 0.7, 0, 1)
    base = {"forest": (34, 52, 60), "ruins": (58, 54, 88), "lake": (40, 48, 96)}[kind]
    col = np.array(base, np.float32) * (1 - t[..., None] * 0.6)
    tex = noise(W, H, 50, hash(kind) % 1000)
    col *= (0.85 + 0.3 * tex[..., None])
    if kind == "lake":
        refl = np.exp(-((np.linspace(0, 1, W)[None, :] - 0.22) ** 2) / 0.003) * (y < 0.42) * (y > 0.3)
        col += np.array(ICE, np.float32) * refl[..., None] * 0.6
    if kind == "ruins":
        tiles = ((np.arange(W)[None, :] // 120 + np.arange(H)[:, None] // 120) % 2) * (y > 0.3)
        col *= (1 - 0.06 * tiles[..., None])
    ground[..., :3] = col
    ground[..., 3] = (y > 0.3) * 255
    img = Image.alpha_composite(img, Image.fromarray(np.clip(ground, 0, 255).astype(np.uint8), "RGBA"))
    # brume de l'horizon + vignette
    mist = Image.new("RGBA", (W, H)); md = ImageDraw.Draw(mist); md.rectangle([0, hz - 40, W, hz + 60], fill=(160, 170, 230, 70))
    img = Image.alpha_composite(img, mist.filter(ImageFilter.GaussianBlur(30)))
    vig = Image.new("RGBA", (W, H)); vd = ImageDraw.Draw(vig)
    for i in range(40):
        vd.rectangle([i * 6, i * 9, W - i * 6, H - i * 9], outline=(0, 0, 0, 6))
    img = Image.alpha_composite(img, vig)
    save(img.convert("RGB"), rel)

# ---------------------------------------------------------------- icônes
def icon_frame(size, round_=False):
    img = Image.new("RGBA", (size, size)); d = ImageDraw.Draw(img)
    if round_:
        d.ellipse([4, 4, size - 4, size - 4], fill=INDIGO + (255,), outline=GOLD + (255,), width=size // 18)
    else:
        d.rounded_rectangle([4, 4, size - 4, size - 4], size // 8, fill=INDIGO + (255,), outline=GOLD + (255,), width=size // 18)
    return img

def sym(kind, size, color):
    """Symbole central dessiné en blanc puis teinté."""
    s = size; m = Image.new("L", (s, s)); d = ImageDraw.Draw(m); c = s / 2
    if kind == "crescent": d.ellipse([c - s * .3, c - s * .3, c + s * .3, c + s * .3], fill=255); d.ellipse([c - s * .15, c - s * .36, c + s * .38, c + s * .2], fill=0)
    elif kind == "waves":
        for k in range(3): d.arc([s * .15, s * (.25 + k * .15), s * .85, s * (.55 + k * .15)], 200, 340, fill=255, width=int(s * .06))
    elif kind == "eye": d.ellipse([s * .18, s * .35, s * .82, s * .65], fill=255); d.ellipse([c - s * .1, c - s * .1, c + s * .1, c + s * .1], fill=0)
    elif kind == "eclipse": d.ellipse([c - s * .28, c - s * .28, c + s * .28, c + s * .28], fill=255); d.ellipse([c - s * .22, c - s * .22, c + s * .22, c + s * .22], fill=0)
    elif kind == "fist": d.rounded_rectangle([s * .3, s * .3, s * .7, s * .7], s // 10, fill=255); d.rectangle([s * .4, s * .7, s * .6, s * .85], fill=255)
    elif kind == "roots":
        for k in range(5): d.line([c, s * .25, s * (.2 + k * .15), s * .8], fill=255, width=int(s * .05))
    elif kind == "trunk": d.rectangle([s * .4, s * .2, s * .6, s * .8], fill=255); d.line([s * .4, s * .4, s * .6, s * .5], fill=0, width=4)
    elif kind == "tree": d.polygon([(c, s * .15), (s * .8, s * .65), (s * .2, s * .65)], fill=255); d.rectangle([s * .45, s * .65, s * .55, s * .85], fill=255)
    elif kind == "blade": d.polygon([(c, s * .12), (s * .62, s * .65), (c, s * .88), (s * .38, s * .65)], fill=255)
    elif kind == "step":
        for k in range(3): d.ellipse([s * (.2 + k * .2), s * (.6 - k * .15), s * (.35 + k * .2), s * (.72 - k * .15)], fill=255)
    elif kind == "skull": d.ellipse([s * .28, s * .22, s * .72, s * .62], fill=255); d.rectangle([s * .36, s * .55, s * .64, s * .72], fill=255); d.ellipse([s * .36, s * .36, s * .46, s * .46], fill=0); d.ellipse([s * .54, s * .36, s * .64, s * .46], fill=0)
    elif kind == "vortex":
        for k in range(4): d.arc([s * (.2 + k * .06), s * (.2 + k * .06), s * (.8 - k * .06), s * (.8 - k * .06)], k * 90, k * 90 + 230, fill=255, width=int(s * .05))
    elif kind == "ray": d.polygon([(s * .2, s * .2), (s * .35, s * .15), (s * .85, s * .75), (s * .7, s * .85)], fill=255)
    elif kind == "hand": d.ellipse([s * .3, s * .4, s * .7, s * .8], fill=255); [d.rounded_rectangle([s * (.3 + k * .1), s * .2, s * (.37 + k * .1), s * .5], 4, fill=255) for k in range(4)]
    elif kind == "sunrise": d.pieslice([s * .2, s * .4, s * .8, s * 1.0], 180, 360, fill=255); d.rectangle([s * .15, s * .7, s * .85, s * .74], fill=255)
    elif kind == "sun":
        d.ellipse([c - s * .18, c - s * .18, c + s * .18, c + s * .18], fill=255)
        for k in range(12): a = k * math.tau / 12; d.line([c + math.cos(a) * s * .24, c + math.sin(a) * s * .24, c + math.cos(a) * s * .38, c + math.sin(a) * s * .38], fill=255, width=int(s * .04))
    elif kind == "flame": d.polygon([(c, s * .12), (s * .72, s * .55), (s * .65, s * .82), (s * .35, s * .82), (s * .28, s * .55)], fill=255)
    elif kind == "drop": d.polygon([(c, s * .15), (s * .68, s * .55), (c, s * .82), (s * .32, s * .55)], fill=255); d.ellipse([s * .32, s * .45, s * .68, s * .82], fill=255)
    elif kind == "stars":
        for k in range(3): a = k * math.tau / 3; d.regular_polygon((c + math.cos(a) * s * .2, c + math.sin(a) * s * .2, s * .1), 4, fill=255)
    elif kind == "snail": d.arc([s * .2, s * .25, s * .7, s * .75], 0, 330, fill=255, width=int(s * .08)); d.line([s * .2, s * .78, s * .85, s * .78], fill=255, width=int(s * .06))
    elif kind == "shield": d.polygon([(c, s * .15), (s * .8, s * .28), (s * .72, s * .65), (c, s * .85), (s * .28, s * .65), (s * .2, s * .28)], fill=255)
    elif kind == "plus": d.rectangle([s * .42, s * .2, s * .58, s * .8], fill=255); d.rectangle([s * .2, s * .42, s * .8, s * .58], fill=255)
    elif kind == "sword_up": d.polygon([(c, s * .12), (s * .58, s * .62), (s * .42, s * .62)], fill=255); d.rectangle([s * .3, s * .62, s * .7, s * .68], fill=255); d.polygon([(s * .7, s * .3), (s * .85, s * .45), (s * .55, s * .45)], fill=255)
    elif kind == "shield_up": d.polygon([(s * .45, s * .2), (s * .75, s * .3), (s * .7, s * .62), (s * .45, s * .8), (s * .2, s * .62), (s * .15, s * .3)], fill=255); d.polygon([(s * .78, s * .15), (s * .9, s * .32), (s * .66, s * .32)], fill=255)
    elif kind == "taunt": d.polygon([(s * .2, s * .3), (s * .8, s * .3), (s * .7, s * .7), (s * .3, s * .7)], fill=255); d.line([s * .5, s * .15, s * .5, s * .3], fill=255, width=6)
    elif kind == "flask": d.ellipse([s * .25, s * .35, s * .75, s * .85], fill=255); d.rectangle([s * .42, s * .15, s * .58, s * .4], fill=255)
    elif kind == "dust":
        for k in range(9): a = k * 0.7; d.regular_polygon((c + math.cos(a) * s * (.08 + k * .03), c + math.sin(a) * s * (.08 + k * .03), s * .06), 4, fill=255)
    elif kind == "star_drop": d.polygon([(c, s * .12), (s * .7, s * .6), (c, s * .88), (s * .3, s * .6)], fill=255); d.regular_polygon((c, s * .6, s * .12), 5, fill=0)
    elif kind == "crystal": d.polygon([(c, s * .1), (s * .75, s * .4), (s * .62, s * .88), (s * .38, s * .88), (s * .25, s * .4)], fill=255); d.line([c, s * .1, c, s * .88], fill=0, width=3)
    elif kind == "mace": d.rectangle([s * .45, s * .35, s * .55, s * .9], fill=255); d.ellipse([s * .3, s * .1, s * .7, s * .45], fill=255)
    elif kind == "armor": d.polygon([(s * .25, s * .2), (s * .75, s * .2), (s * .85, s * .35), (s * .72, s * .85), (s * .28, s * .85), (s * .15, s * .35)], fill=255); d.ellipse([s * .4, s * .12, s * .6, s * .28], fill=0)
    elif kind == "helm": d.chord([s * .2, s * .15, s * .8, s * .75], 180, 360, fill=255); d.rectangle([s * .2, s * .45, s * .8, s * .78], fill=255); d.rectangle([s * .3, s * .5, s * .7, s * .58], fill=0)
    elif kind == "pendant": d.arc([s * .25, s * .1, s * .75, s * .55], 200, 340, fill=255, width=int(s * .04)); d.polygon([(c, s * .45), (s * .65, s * .65), (c, s * .9), (s * .35, s * .65)], fill=255)
    elif kind == "ring": d.ellipse([s * .22, s * .3, s * .78, s * .86], outline=255, width=int(s * .1)); d.regular_polygon((c, s * .28, s * .12), 6, fill=255)
    elif kind == "scroll": d.rounded_rectangle([s * .22, s * .2, s * .78, s * .8], 8, fill=255); d.ellipse([s * .14, s * .14, s * .3, s * .3], fill=255); d.ellipse([s * .7, s * .7, s * .86, s * .86], fill=255); d.line([s * .32, s * .4, s * .68, s * .4], fill=0, width=5); d.line([s * .32, s * .55, s * .62, s * .55], fill=0, width=5)
    elif kind == "target":
        for r in (.32, .2): d.ellipse([c - s * r, c - s * r, c + s * r, c + s * r], outline=255, width=int(s * .05))
        d.ellipse([c - s * .06, c - s * .06, c + s * .06, c + s * .06], fill=255)
    col = Image.new("RGBA", (s, s), color + (255,)); col.putalpha(m)
    glow = Image.new("RGBA", (s, s), color + (0,)); glow.putalpha(m.filter(ImageFilter.GaussianBlur(s // 20)))
    return Image.alpha_composite(glow, col)

SK = [("crescent", CYAN), ("waves", (200, 210, 255)), ("eye", CYAN), ("eclipse", VIOLET),
      ("fist", (180, 140, 90)), ("roots", (120, 230, 120)), ("trunk", (170, 130, 80)), ("tree", (120, 230, 120)),
      ("blade", (255, 140, 60)), ("step", (255, 120, 60)), ("skull", (255, 90, 60)), ("vortex", (255, 140, 60)),
      ("ray", GOLD), ("hand", (255, 230, 160)), ("sunrise", GOLD), ("sun", (255, 200, 120))]
SKN = ["eclat_lunaire","maree_argent","veille_nocturne","eclipse","coup_ecorce","racines_protectrices","peau_de_chene","foret_eveillee","lame_de_braise","pas_de_cendre","soif_execution","tempete_ardente","rayon_aube","lumiere_guerisseuse","grace_solaire","aube_radieuse"]
NEG = (255, 90, 140); POS = CYAN
ST = [("flame", NEG), ("drop", (160, 255, 120)), ("stars", (255, 220, 120)), ("snail", NEG), ("shield", POS),
      ("plus", POS), ("sword_up", GOLD), ("shield_up", GOLD), ("taunt", GOLD), ("target", NEG)]
STN = ["brulure","poison","etourdi","ralenti","bouclier","regeneration","attaque_plus","defense_plus","provocation","marque"]

if __name__ == "__main__":
    rigs = {f[:-5]: json.load(open(P("data/rigs", f))) for f in os.listdir(P("data/rigs")) if f.endswith(".json")}
    heroes = {f[:-5]: json.load(open(P("data/heroes", f))) for f in os.listdir(P("data/heroes")) if f.endswith(".json")}
    enemies = {f[:-5]: json.load(open(P("data/enemies", f))) for f in os.listdir(P("data/enemies")) if f.endswith(".json")}
    for hid, h in heroes.items():
        sheet = gen_unit(hid, rigs[h["assets"]["rig"]], LOOKS[hid], f"assets/heroes/{hid}/parts")
        save(sheet, f"assets/heroes/{hid}/hero_{hid}_battle.png")
        # splash 2:3 : cadre doré + personnage agrandi sur fond nocturne
        sp = Image.new("RGBA", (800, 1200), NIGHT + (255,)); d = ImageDraw.Draw(sp)
        for i in range(60): d.ellipse([400 - 600 + i * 8, 300 - 600 + i * 8, 400 + 600 - i * 8, 300 + 600 - i * 8], fill=mix(NIGHT, LOOKS[hid]["accent"], i / 200) + (255,))
        big = sheet.resize((int(sheet.width * 1.8), int(sheet.height * 1.8)), Image.LANCZOS)
        sp.alpha_composite(big, (400 - big.width // 2, 1180 - big.height))
        d = ImageDraw.Draw(sp); d.rounded_rectangle([12, 12, 788, 1188], 30, outline=GOLD + (255,), width=12)
        save(sp, f"assets/heroes/{hid}/hero_{hid}_splash.png")
    for eid, e in enemies.items():
        base = "bosses" if e.get("is_boss") else "enemies"
        sheet = gen_unit(eid, rigs[e["rig"]], LOOKS[eid], f"assets/{base}/{eid}/parts")
        if e.get("is_boss"):
            save(sheet, f"assets/bosses/{eid}/boss_{eid}_normal.png")
            sheet2 = gen_unit(eid, rigs[e["rig"]], LOOKS[eid + "_enraged"], f"assets/bosses/{eid}/parts_enraged")
            save(sheet2, f"assets/bosses/{eid}/boss_{eid}_enraged.png")
        else:
            save(sheet, f"assets/enemies/{eid}/enemy_{eid}.png")
    battle_bg("forest", "assets/backgrounds/battle/battle_forest_edge.png")
    battle_bg("ruins", "assets/backgrounds/battle/battle_ruins.png")
    battle_bg("lake", "assets/backgrounds/battle/battle_lake_shore.png")
    for i, ((k, c), n) in enumerate(zip(SK, SKN), 1):
        ic = icon_frame(256); ic.alpha_composite(sym(k, 256, c)); save(ic, f"assets/icons/skills/sk_{i:02d}_{n}.png")
    for i, ((k, c), n) in enumerate(zip(ST, STN), 1):
        ic = icon_frame(128, True); ic.alpha_composite(sym(k, 128, c)); save(ic, f"assets/icons/status/st_{i:02d}_{n}.png")
    # icônes de compétences des héros P3 (SK-17..48) : symbole par type, couleur de faction
    FCOL = {"lune": (124, 92, 255), "sylve": (120, 230, 120), "abysse": CYAN, "braise": (255, 122, 61), "aube": GOLD}
    KSYM = {"basic": ["blade", "ray", "fist", "crescent"], "active": ["waves", "roots", "step", "hand"], "passive": ["eye", "trunk", "skull", "sun"], "ultimate": ["eclipse", "vortex", "tree", "sunrise"]}
    for f in sorted(x for x in os.listdir(P("data/skills")) if x.endswith(".json")):
        sd = json.load(open(P("data/skills", f)))
        icon = sd.get("icon", "")
        if not icon.startswith("SK-") or int(icon[3:]) < 17:
            continue
        hid = sd["id"].rsplit("_", 1)[0]
        fac = heroes[hid]["faction"]
        k = KSYM[sd["kind"]][int(icon[3:]) % 4]
        ic = icon_frame(256); ic.alpha_composite(sym(k, 256, FCOL[fac])); save(ic, f"assets/icons/skills/sk_{int(icon[3:]):02d}.png")
    for f in sorted(x for x in os.listdir(P("data/items")) if x.endswith(".json")):
        it = json.load(open(P("data/items", f)))
        n = int(it["icon"].split("-")[1])
        if n < 8:
            continue
        if it["kind"] == "shard":
            c = FCOL[heroes[it["hero"]]["faction"]]; k = "crystal"
        else:
            c = CYAN if it["id"] == "scroll_standard" else GOLD; k = "scroll"
        ic = icon_frame(256, True); ic.alpha_composite(sym(k, 256, c)); save(ic, f"assets/icons/items/it_{n:02d}_{it['id']}.png")
    # cristal d'invocation (UI-16)
    cr = Image.new("RGBA", (512, 768))
    body = shade(poly(512, 768, [(0.5, 0), (0.85, 0.35), (0.7, 0.95), (0.3, 0.95), (0.15, 0.35)]), (160, 140, 255), (60, 40, 150), rim=CYAN, rim_strength=0.9)
    cr.alpha_composite(body)
    d = ImageDraw.Draw(cr)
    for x0, y0, x1, y1 in [(256, 0, 256, 730), (77, 270, 256, 420), (435, 270, 256, 420)]:
        d.line([x0, y0, x1, y1], fill=(255, 255, 255, 90), width=4)
    cr = glow_dot(cr, (256, 330), 40, CYAN)
    save(cr, "assets/ui/frames/ui_summon_crystal.png")
    # objets (hors annexe)
    ITEMS = [(1, "hero_xp", "flask", (180, 160, 255)), (2, "rune_dust", "dust", CYAN), (3, "star_tear", "star_drop", (255, 220, 140)),
             (4, "shard_selene", "crystal", CYAN), (5, "shard_orme", "crystal", (120, 230, 120)), (6, "shard_cendre", "crystal", (255, 122, 61)), (7, "shard_aurele", "crystal", GOLD)]
    for i, n, k, c in ITEMS:
        ic = icon_frame(256, True); ic.alpha_composite(sym(k, 256, c)); save(ic, f"assets/icons/items/it_{i:02d}_{n}.png")
    EQ = [(1, "veille", "weapon", "blade"), (2, "veille", "armor", "armor"), (3, "veille", "helm", "helm"), (4, "veille", "accessory", "pendant"),
          (5, "ecorce", "weapon", "mace"), (6, "ecorce", "armor", "armor"), (7, "ecorce", "helm", "helm"), (8, "ecorce", "accessory", "ring")]
    for i, st, slot, k in EQ:
        c = (150, 170, 255) if st == "veille" else (150, 210, 120)
        ic = icon_frame(256); ic.alpha_composite(sym(k, 256, c)); save(ic, f"assets/icons/equipment/eq_{i:02d}_{st}_{slot}.png")
    print("Placeholders de combat générés.")
