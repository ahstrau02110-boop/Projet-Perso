#!/usr/bin/env python3
"""Génère les assets PLACEHOLDER_ de P0 (décor, logo, UI) dans la palette du jeu.

Ce ne sont PAS des assets finaux : ils servent à poser la mise en page, la parallaxe
et le thème en attendant les peintures de l'annexe A. Chaque fichier est préfixé
PLACEHOLDER_ et listé dans ASSETS_TODO.md. Un asset final déposé avec le nom cible
prend automatiquement le dessus (AssetRegistry).

Usage : python3 tools/gen_placeholders.py   (depuis la racine du projet)
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda *p: os.path.join(ROOT, "assets", *p)

NIGHT = (14, 16, 32)
INDIGO = (28, 33, 64)
ICE = (232, 236, 255)
VIOLET = (124, 92, 255)
CYAN = (46, 230, 214)
PINK = (255, 106, 213)
GOLD = (255, 211, 107)
GOLD_DARK = (150, 104, 38)
RARITY = {"common": (138, 143, 152), "rare": (58, 141, 255), "epic": (155, 92, 255), "legendary": (255, 182, 46)}

# Décor : moitié de la résolution cible 2160x3840 (allège le dépôt, cf. DECISIONS.md)
BW, BH = 1080, 1920
rng = np.random.default_rng(7)
random.seed(7)


def save(img, *path):
    p = A(*path)
    d, f = os.path.split(p)
    os.makedirs(d, exist_ok=True)
    img.save(os.path.join(d, "PLACEHOLDER_" + f), optimize=True)


def noise(w, h, scale, seed):
    """Bruit lissé multi-octaves (0..1)."""
    g = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    s = scale
    for _ in range(4):
        small = g.random((max(2, h // s), max(2, w // s))).astype(np.float32)
        im = Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        acc += np.asarray(im, np.float32) / 255 * amp
        tot += amp
        amp *= 0.5
        s = max(2, s // 2)
    return acc / tot


def lerp(c1, c2, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.array(c1, np.float32) * (1 - t) + np.array(c2, np.float32) * t


def rgba(arr_rgb, alpha):
    a = np.clip(alpha, 0, 1)[..., None] * 255
    return Image.fromarray(np.concatenate([np.clip(arr_rgb, 0, 255), a], -1).astype(np.uint8), "RGBA")


def ridge(w, base, amp, seed, rough=0.5):
    """Ligne de crête 1D (midpoint displacement)."""
    g = random.Random(seed)
    pts = [base + g.uniform(-amp, amp), base + g.uniform(-amp, amp)]
    n = 1
    while n < w:
        new = []
        for i in range(len(pts) - 1):
            new += [pts[i], (pts[i] + pts[i + 1]) / 2 + g.uniform(-amp, amp)]
        new.append(pts[-1])
        pts = new
        amp *= rough
        n = len(pts)
    xs = np.linspace(0, len(pts) - 1, w)
    return np.interp(xs, np.arange(len(pts)), pts)


# ---------- BG-01 ciel + lune ----------
def bg_sky():
    y = np.linspace(0, 1, BH)[:, None] * np.ones((1, BW))
    col = lerp((40, 22, 92), NIGHT, y ** 0.8)
    neb = noise(BW, BH, 220, 1)
    neb2 = noise(BW, BH, 120, 2)
    band = np.exp(-((np.linspace(0, 1, BW)[None, :] - 0.25 - y * 0.6) ** 2) / 0.02)
    col += lerp((0, 0, 0), VIOLET, neb * band * 0.9) * 0.6
    col += lerp((0, 0, 0), CYAN, neb2 * band * 0.5) * 0.35
    col += lerp((0, 0, 0), PINK, (neb * neb2) * band * 0.8) * 0.3
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).convert("RGBA")
    d = ImageDraw.Draw(img)
    for _ in range(1400):
        x, yy = random.randrange(BW), random.randrange(int(BH * 0.8))
        r = random.choice([0.6, 0.8, 1, 1, 1.4, 2])
        c = random.choice([ICE, ICE, (200, 210, 255), CYAN, GOLD])
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=c + (random.randint(120, 255),))
    # lune en haut à gauche (source de lumière imposée)
    mx, my, mr = int(BW * 0.34), int(BH * 0.2), int(BW * 0.2)
    glow = Image.new("RGBA", (BW, BH))
    gd = ImageDraw.Draw(glow)
    for i in range(30, 0, -1):
        rr = mr + i * 14
        gd.ellipse([mx - rr, my - rr, mx + rr, my + rr], fill=(200, 200, 255, int(5 + (30 - i) * 0.8)))
    glow = glow.filter(ImageFilter.GaussianBlur(30))
    img = Image.alpha_composite(img, glow)
    moon = np.zeros((BH, BW), np.float32)
    yy, xx = np.ogrid[:BH, :BW]
    dist = np.sqrt((xx - mx) ** 2 + (yy - my) ** 2)
    disk = np.clip((mr - dist) / 2, 0, 1)
    craters = noise(BW, BH, 60, 3)
    shade = np.clip(1 - ((xx - mx + mr * 0.3) ** 2 + (yy - my + mr * 0.3) ** 2) / (2.2 * mr * mr), 0.55, 1)
    mcol = lerp((170, 175, 215), (246, 246, 255), craters * shade)
    img = Image.alpha_composite(img, rgba(mcol, disk))
    save(img, "backgrounds", "home", "bg_01_sky_moon.png")


def mountain_layer(base, amp, colors, seed, mist_col, fname, rough=0.55, alpha_top=1.0):
    h = ridge(BW, base * BH, amp * BH, seed, rough)
    yy = np.arange(BH)[:, None]
    mask = (yy > h[None, :]).astype(np.float32)
    mask = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
    depth = np.clip((yy - h[None, :]) / (BH * 0.35), 0, 1)
    tex = noise(BW, BH, 90, seed + 10)
    col = lerp(colors[0], colors[1], depth * 0.8 + tex * 0.2)
    # rim light cyan sur la crête, côté lune (gauche)
    rim = np.exp(-np.clip(yy - h[None, :], 0, None) / 6.0) * mask
    side = np.clip(1.2 - np.linspace(0, 1, BW)[None, :], 0.2, 1)
    col += lerp((0, 0, 0), CYAN, rim * side) * 0.8
    mist = np.exp(-((yy - (h.mean() + BH * 0.08)) ** 2) / (2 * (BH * 0.05) ** 2)) * noise(BW, BH, 160, seed + 20)
    col = col * (1 - mist[..., None] * 0.6) + np.array(mist_col, np.float32) * mist[..., None] * 0.6
    alpha = np.clip(mask * alpha_top + mist * 0.5 * (yy > h.min() - BH * 0.05), 0, 1)
    save(rgba(col, alpha), "backgrounds", "home", fname)
    return h


def bg_forest():
    yy = np.arange(BH)[:, None]
    img = Image.new("RGBA", (BW, BH))
    d = ImageDraw.Draw(img)
    base = BH * 0.6
    g = random.Random(4)
    for _ in range(75):
        x = g.uniform(-40, BW + 40)
        hgt = g.uniform(BH * 0.12, BH * 0.28)
        w = hgt * g.uniform(0.18, 0.3)
        top = base - hgt + g.uniform(-30, 40)
        c = tuple(int(v) for v in np.array(INDIGO) * g.uniform(0.5, 0.9))
        for k in range(6):  # sapin en étages
            t = k / 6
            ty = top + t * hgt * 0.85
            ww = w * (0.3 + t * 0.7)
            d.polygon([(x, ty), (x - ww, ty + hgt * 0.25), (x + ww, ty + hgt * 0.25)], fill=c + (255,))
        d.rectangle([x - 4, top + hgt * 0.9, x + 4, BH], fill=c + (255,))
    d.rectangle([0, base + 60, BW, BH], fill=(18, 20, 44, 255))
    arr = np.asarray(img, np.float32)
    rim = np.asarray(img.split()[3].filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    arr[..., :3] += np.array(CYAN, np.float32) * rim[..., None] * 0.5 * np.clip(1.2 - np.linspace(0, 1, BW)[None, :, None], 0.2, 1)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    glow = Image.new("RGBA", (BW, BH))
    gd = ImageDraw.Draw(glow)
    for _ in range(60):
        x, y = g.uniform(0, BW), g.uniform(base - BH * 0.15, base + BH * 0.1)
        r = g.uniform(3, 7)
        gd.ellipse([x - r * 4, y - r * 4, x + r * 4, y + r * 4], fill=CYAN + (40,))
        gd.ellipse([x - r, y - r, x + r, y + r], fill=(200, 255, 250, 230))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(2)))
    save(img, "backgrounds", "home", "bg_03_forest.png")


def bg_ruins():
    img = Image.new("RGBA", (BW, BH))
    d = ImageDraw.Draw(img)
    stone, stone_l = (52, 50, 92), (88, 84, 140)
    cx, base = BW * 0.5, BH * 0.66
    # piliers + arche
    for px in (cx - 300, cx + 300):
        d.rectangle([px - 70, base - 760, px + 70, base], fill=stone + (255,))
        for k in range(10):
            yk = base - 760 + k * 76
            d.line([px - 70, yk, px + 70, yk], fill=(30, 28, 60, 255), width=4)
        d.rectangle([px - 90, base - 40, px + 90, base], fill=stone_l + (255,))
    d.arc([cx - 370, base - 1130, cx + 370, base - 390], 180, 360, fill=stone + (255,), width=140)
    d.arc([cx - 300, base - 1060, cx + 300, base - 460], 180, 360, fill=(30, 28, 60, 255), width=4)
    # runes cyan gravées
    g = random.Random(5)
    for k in range(13):
        a = math.pi + k * math.pi / 12
        rx, ry = cx + math.cos(a) * 335, base - 760 + math.sin(a) * 335
        d.text((rx - 10, ry - 14), g.choice("ᚠᚢᚦᚨᚱᚲᚷᚹᛉᛊᛏᛒ"), fill=CYAN + (255,))
        d.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=CYAN + (220,))
    # ruines latérales
    for px, hh in ((80, 420), (180, 260), (BW - 120, 520), (BW - 30, 300)):
        d.rectangle([px - 45, base - hh, px + 45, base], fill=stone + (255,))
    # lierre
    for _ in range(260):
        x = g.choice([cx - 300, cx + 300]) + g.uniform(-75, 75)
        y = base - g.uniform(100, 900)
        d.ellipse([x - 7, y - 4, x + 7, y + 4], fill=(30, 90, 80, 255))
    arr = np.asarray(img, np.float32)
    tex = noise(BW, BH, 40, 9)
    arr[..., :3] *= (0.75 + 0.5 * tex[..., None])
    side = np.clip(1.3 - np.linspace(0, 1, BW)[None, :, None], 0.3, 1.1)
    arr[..., :3] *= side
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    glow = img.split()[3].filter(ImageFilter.GaussianBlur(18))
    halo = Image.new("RGBA", (BW, BH), VIOLET + (0,))
    halo.putalpha(glow.point(lambda v: v * 0.25))
    out = Image.alpha_composite(halo, img)
    save(out, "backgrounds", "home", "bg_04_ruins_arch.png")


def bg_lake():
    yy = np.arange(BH)[:, None] * np.ones((1, BW))
    top = BH * 0.64
    t = np.clip((yy - top) / (BH * 0.36), 0, 1)
    col = lerp((70, 60, 150), NIGHT, t ** 0.6)
    ripple = noise(BW, BH, 30, 11)
    xs = np.linspace(0, 1, BW)[None, :]
    refl = np.exp(-((xs - 0.34) ** 2) / 0.004) * (1 - t) * (0.5 + ripple)
    col += lerp((0, 0, 0), ICE, refl) * 0.7
    col += lerp((0, 0, 0), CYAN, (ripple > 0.62) * (1 - t) * 0.6) * 0.4
    alpha = (yy > top).astype(np.float32)
    shore = np.exp(-np.abs(yy - top) / 8)
    col += lerp((0, 0, 0), VIOLET, shore) * 0.5
    mist = np.exp(-((yy - top) ** 2) / (2 * 40 ** 2)) * noise(BW, BH, 120, 12)
    alpha = np.clip(alpha + mist * 0.7, 0, 1)
    col = col * (1 - mist[..., None] * 0.5) + np.array((170, 180, 230)) * mist[..., None] * 0.5
    save(rgba(col, alpha), "backgrounds", "home", "bg_05_lake.png")


def bg_foreground():
    img = Image.new("RGBA", (BW, BH))
    d = ImageDraw.Draw(img)
    g = random.Random(6)
    cx, cy = BW * 0.5, BH * 0.79
    # plateforme circulaire gravée (vue en perspective)
    rx, ry = 330, 95
    d.ellipse([cx - rx, cy - ry + 40, cx + rx, cy + ry + 40], fill=(24, 22, 48, 255))
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(70, 66, 120, 255))
    for k, (kx, ky, c) in enumerate([(0.92, 0.92, GOLD), (0.7, 0.7, CYAN), (0.45, 0.45, VIOLET)]):
        d.ellipse([cx - rx * kx, cy - ry * ky, cx + rx * kx, cy + ry * ky], outline=c + (230,), width=4 if k == 0 else 3)
    for k in range(16):
        a = k * math.tau / 16
        x1, y1 = cx + math.cos(a) * rx * 0.72, cy + math.sin(a) * ry * 0.72
        x2, y2 = cx + math.cos(a) * rx * 0.9, cy + math.sin(a) * ry * 0.9
        d.line([x1, y1, x2, y2], fill=CYAN + (200,), width=3)
    # rochers bords
    for side in (-1, 1):
        for _ in range(7):
            x = (0 if side < 0 else BW) + side * -g.uniform(0, 260)
            y = BH - g.uniform(0, 380)
            r = g.uniform(60, 170)
            pts = [(x + math.cos(a) * r * g.uniform(0.7, 1.1), y + math.sin(a) * r * g.uniform(0.6, 1.0)) for a in np.linspace(0, math.tau, 9)]
            d.polygon(pts, fill=(20 + g.randint(0, 15), 20 + g.randint(0, 10), 44 + g.randint(0, 20), 255))
    # herbes hautes
    for _ in range(420):
        x = g.uniform(0, BW)
        if abs(x - cx) < rx * 0.95 and g.random() < 0.85:
            continue
        y0 = BH - g.uniform(0, 260) if abs(x - cx) < rx else BH - g.uniform(0, 520)
        h = g.uniform(80, 260)
        bend = g.uniform(-60, 60)
        c = (18 + g.randint(0, 20), 30 + g.randint(0, 30), 60 + g.randint(0, 30), 255)
        d.line([x, y0, x + bend * 0.5, y0 - h * 0.6, x + bend, y0 - h], fill=c, width=g.randint(3, 6))
    d.rectangle([0, BH - 120, BW, BH], fill=(12, 12, 28, 255))
    arr = np.asarray(img, np.float32)
    rim = np.asarray(img.split()[3].filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
    arr[..., :3] += np.array(CYAN, np.float32) * rim[..., None] * 0.35
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    save(img, "backgrounds", "home", "bg_06_foreground.png")


# ---------- UI ----------
def gold_grad(w, h):
    y = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    band = 0.5 + 0.5 * np.cos(y * math.pi * 2.2)
    return lerp(GOLD_DARK, GOLD, band)


def frame_img(w, h, border, fill_rgba, radius=36, ornate=True, accent=GOLD):
    """Cadre doré gravé : liseré dégradé + coins ornés. Base des 9-patch."""
    base = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(base)
    d.rounded_rectangle([4, 4, w - 5, h - 5], radius, fill=fill_rgba)
    mask = Image.new("L", (w, h))
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([4, 4, w - 5, h - 5], radius, outline=255, width=border)
    md.rounded_rectangle([border + 10, border + 10, w - border - 11, h - border - 11], max(4, radius - border), outline=200, width=3)
    gold = Image.fromarray(gold_grad(w, h).astype(np.uint8)).convert("RGBA")
    if accent != GOLD:
        gold = Image.fromarray(lerp(tuple(int(c * 0.5) for c in accent), accent, np.asarray(gold.convert("L"), np.float32) / 255).astype(np.uint8)).convert("RGBA")
    gold.putalpha(mask)
    base = Image.alpha_composite(base, gold)
    if ornate:
        d = ImageDraw.Draw(base)
        for (x, y) in ((border + 6, border + 6), (w - border - 7, border + 6), (border + 6, h - border - 7), (w - border - 7, h - border - 7)):
            r = border * 0.9
            d.polygon([(x, y - r), (x + r * 0.55, y), (x, y + r), (x - r * 0.55, y)], fill=accent + (255,), outline=GOLD_DARK + (255,))
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=CYAN + (255,))
    shade = Image.new("RGBA", (w, h))
    ImageDraw.Draw(shade).rounded_rectangle([4, h * 0.55, w - 5, h - 5], radius, fill=(0, 0, 0, 40))
    return Image.alpha_composite(base, shade)


def btn(fill_top, fill_bot, accent, state):
    w, h = 360, 144
    if state == "pressed":
        fill_top, fill_bot = tuple(int(c * 0.75) for c in fill_top), tuple(int(c * 0.75) for c in fill_bot)
    if state == "disabled":
        gray = lambda c: tuple(int(sum(c) / 3 * 0.6) for _ in range(3))
        fill_top, fill_bot, accent = gray(fill_top), gray(fill_bot), (110, 110, 120)
    y = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    body = lerp(fill_top, fill_bot, y)
    shine = np.exp(-((y - 0.18) ** 2) / 0.01) * 0.35
    body += 255 * shine[..., None]
    mask = Image.new("L", (w, h))
    # forme propre au jeu : rectangle à pans coupés + pointes latérales
    pts = [(28, 8), (w - 28, 8), (w - 6, h / 2), (w - 28, h - 8), (28, h - 8), (6, h / 2)]
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    img = rgba(body, np.asarray(mask, np.float32) / 255)
    d = ImageDraw.Draw(img)
    d.polygon(pts, outline=accent + (255,), width=5)
    inner = [(36, 18), (w - 36, 18), (w - 18, h / 2), (w - 36, h - 18), (36, h - 18), (18, h / 2)]
    d.polygon(inner, outline=accent + (120,), width=2)
    for x in (6, w - 6):
        d.ellipse([x - 6, h / 2 - 6, x + 6, h / 2 + 6], fill=GOLD + (255,) if state != "disabled" else (120, 120, 120, 255))
    return img


def icon_canvas(s=256):
    return Image.new("RGBA", (s, s)), s


def gold_fill(img):
    a = img.split()[3]
    g = Image.fromarray(gold_grad(*img.size).astype(np.uint8)).convert("RGBA")
    g.putalpha(a)
    edge = a.filter(ImageFilter.FIND_EDGES)
    out = Image.alpha_composite(g, Image.merge("RGBA", (edge.point(lambda v: 60),) * 3 + (edge,)))
    return out


def nav_icon(kind, active):
    img, s = icon_canvas()
    d = ImageDraw.Draw(img)
    c = (255, 255, 255, 255)
    if kind == "hero":  # casque
        d.chord([48, 40, 208, 200], 180, 360, fill=c)
        d.rectangle([48, 118, 208, 190], fill=c)
        d.rectangle([118, 30, 138, 130], fill=c)
        d.rectangle([70, 128, 186, 146], fill=(0, 0, 0, 0))
        d.polygon([(48, 190), (90, 190), (70, 226)], fill=c)
        d.polygon([(208, 190), (166, 190), (186, 226)], fill=c)
    elif kind == "campaign":  # épées croisées
        for sgn in (1, -1):
            pts = [(128 - sgn * 90, 40), (128 - sgn * 70, 40), (128 + sgn * 80, 190), (128 + sgn * 64, 206)]
            d.polygon(pts, fill=c)
            hx, hy = 128 + sgn * 72, 198
            d.line([hx - sgn * 30, hy + 30, hx + sgn * 30, hy - 30], fill=c, width=16)
            d.ellipse([hx + sgn * 22 - 12, hy + 22 - 12, hx + sgn * 22 + 12, hy + 22 + 12], fill=c)
    elif kind == "summon":  # cristal
        d.polygon([(128, 24), (196, 100), (128, 232), (60, 100)], fill=c)
        d.line([(60, 100), (196, 100)], fill=(0, 0, 0, 90), width=4)
        d.line([(128, 24), (128, 232)], fill=(0, 0, 0, 60), width=3)
    elif kind == "guild":  # bouclier
        d.polygon([(128, 24), (210, 56), (200, 150), (128, 232), (56, 150), (46, 56)], fill=c)
        d.polygon([(128, 60), (176, 80), (170, 142), (128, 196), (86, 142), (80, 80)], fill=(0, 0, 0, 0))
        d.ellipse([108, 106, 148, 146], fill=c)
    elif kind == "shop":  # sac
        d.ellipse([50, 90, 206, 232], fill=c)
        d.polygon([(90, 70), (166, 70), (186, 120), (70, 120)], fill=c)
        d.rectangle([84, 60, 172, 78], fill=c)
        d.ellipse([112, 140, 144, 172], fill=(0, 0, 0, 0))
    img = gold_fill(img)
    if active:
        glow = img.split()[3].filter(ImageFilter.GaussianBlur(14))
        halo = Image.new("RGBA", img.size, CYAN + (0,))
        halo.putalpha(glow.point(lambda v: min(255, v * 1.5)))
        img = Image.alpha_composite(halo, img)
    else:
        arr = np.asarray(img, np.float32)
        lum = arr[..., :3].mean(-1, keepdims=True)
        arr[..., :3] = lum * 0.55 + np.array(INDIGO) * 0.3
        img = Image.fromarray(arr.astype(np.uint8), "RGBA")
    return img


def currency(kind):
    img, s = icon_canvas(128)
    d = ImageDraw.Draw(img)
    if kind == "gold":
        d.ellipse([10, 10, 118, 118], fill=GOLD_DARK + (255,))
        d.ellipse([16, 14, 112, 110], fill=GOLD + (255,))
        d.ellipse([34, 32, 94, 92], outline=GOLD_DARK + (255,), width=5)
        d.polygon([(64, 40), (74, 62), (64, 84), (54, 62)], fill=(255, 245, 200, 255))
    elif kind == "gems":
        d.polygon([(64, 8), (116, 48), (64, 122), (12, 48)], fill=(20, 150, 150, 255))
        d.polygon([(64, 8), (116, 48), (64, 60), (12, 48)], fill=CYAN + (255,))
        d.polygon([(64, 18), (90, 46), (64, 52), (38, 46)], fill=(200, 255, 250, 255))
    else:
        d.polygon([(64, 6), (98, 64), (64, 122), (30, 64)], fill=VIOLET + (255,))
        d.polygon([(64, 6), (98, 64), (64, 64)], fill=(190, 170, 255, 255))
        d.polygon([(70, 30), (54, 70), (68, 70), (58, 100), (80, 58), (66, 58)], fill=GOLD + (255,))
    return img


def rarity_frame(name):
    col = RARITY[name]
    img = frame_img(256, 320, 16, (14, 16, 32, 0), radius=24, accent=col)
    if name == "legendary":
        holo = noise(256, 320, 40, 21)
        arr = np.asarray(img, np.float32)
        a = arr[..., 3:] / 255
        hue = lerp(PINK, CYAN, holo)
        arr[..., :3] = arr[..., :3] * (1 - 0.25 * a) + hue * 0.25 * a
        img = Image.fromarray(arr.astype(np.uint8), "RGBA")
    return img


def gear():
    img, s = icon_canvas(128)
    d = ImageDraw.Draw(img)
    c = (255, 255, 255, 255)
    for k in range(8):
        a = k * math.tau / 8
        x, y = 64 + math.cos(a) * 46, 64 + math.sin(a) * 46
        d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=c)
    d.ellipse([22, 22, 106, 106], fill=c)
    d.ellipse([46, 46, 82, 82], fill=(0, 0, 0, 0))
    return gold_fill(img)


def divider():
    w, h = 800, 48
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    for x0, x1 in ((40, 360), (440, 760)):
        d.line([x0, h / 2, x1, h / 2], fill=(255, 255, 255, 255), width=4)
    d.polygon([(400, 6), (424, 24), (400, 42), (376, 24)], fill=(255, 255, 255, 255))
    for x in (30, 770, 370, 430):
        d.ellipse([x - 6, 18, x + 6, 30], fill=(255, 255, 255, 255))
    img = gold_fill(img)
    ImageDraw.Draw(img).ellipse([394, 18, 406, 30], fill=CYAN + (255,))
    return img


def logo():
    w, h = 1000, 560
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    cx, cy = w / 2, 170
    d.ellipse([cx - 140, cy - 140, cx + 140, cy + 140], outline=(255, 255, 255, 255), width=14)
    d.ellipse([cx - 112, cy - 112, cx + 112, cy + 112], fill=(255, 255, 255, 255))
    d.ellipse([cx - 70, cy - 132, cx + 140, cy + 92], fill=(0, 0, 0, 0))
    for k in range(8):
        a = k * math.tau / 8
        x, y = cx + math.cos(a) * 166, cy + math.sin(a) * 166
        d.polygon([(x + math.cos(a) * 24, y + math.sin(a) * 24), (x + math.cos(a + 1.6) * 9, y + math.sin(a + 1.6) * 9),
                   (x - math.cos(a) * 8, y - math.sin(a) * 8), (x + math.cos(a - 1.6) * 9, y + math.sin(a - 1.6) * 9)], fill=(255, 255, 255, 255))
    font = ImageFont.truetype(A("fonts", "cinzel_decorative_bold.ttf"), 96)
    for i, line in enumerate(("Veilleurs", "de Lune")):
        tw = d.textlength(line, font=font)
        d.text((cx - tw / 2, 330 + i * 110 - 20), line, font=font, fill=(255, 255, 255, 255))
    img = gold_fill(img)
    glow = img.split()[3].filter(ImageFilter.GaussianBlur(16))
    halo = Image.new("RGBA", img.size, VIOLET + (0,))
    halo.putalpha(glow.point(lambda v: min(255, v)))
    img = Image.alpha_composite(halo, img)
    ImageDraw.Draw(img).ellipse([cx - 16, cy - 16, cx + 16, cy + 16], fill=CYAN + (255,))
    return img


if __name__ == "__main__":
    bg_sky()
    mountain_layer(0.42, 0.12, ((58, 48, 120), INDIGO), 31, (90, 200, 220), "bg_02_mountains.png", alpha_top=0.95)
    bg_forest()
    bg_ruins()
    bg_lake()
    bg_foreground()
    save(logo(), "logo", "logo.png")
    save(frame_img(256, 256, 18, INDIGO + (235,)), "ui", "frames", "ui_frame_gold.png")
    for st in ("normal", "pressed", "disabled"):
        save(btn((150, 120, 255), (86, 52, 200), CYAN, st), "ui", "buttons", f"ui_btn_primary_{st}.png")
        save(btn((50, 58, 110), (24, 28, 60), GOLD, st), "ui", "buttons", f"ui_btn_secondary_{st}.png")
    for k in ("hero", "campaign", "summon", "guild", "shop"):
        for active in (True, False):
            save(nav_icon(k, active), "ui", "nav", f"ui_nav_{k}_{'active' if active else 'inactive'}.png")
    for k in ("gold", "gems", "energy"):
        save(currency(k), "ui", "currency", f"ui_cur_{k}.png")
    for r in RARITY:
        save(rarity_frame(r), "ui", "rarity", f"ui_rarity_{r}.png")
    save(frame_img(512, 512, 22, (20, 22, 48, 245), radius=44), "ui", "popup", "ui_popup_bg.png")
    save(divider(), "ui", "frames", "ui_divider.png")
    save(gear(), "ui", "frames", "ui_icon_settings.png")
    print("Placeholders générés.")
