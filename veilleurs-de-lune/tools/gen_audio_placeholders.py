#!/usr/bin/env python3
"""Sons PLACEHOLDER_ (synthèse procédurale) + table data/config/audio.json.
Effets courts en WAV 22 kHz mono, 2 boucles musicales en OGG (ffmpeg).
Usage : python3 tools/gen_audio_placeholders.py   (depuis la racine du projet)"""
import json, os, subprocess, wave
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 22050


def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))
    return e


def tone(f, d, kind="sine", a=0.005, r=0.2, sweep=0.0):
    n = int(SR * d)
    t = np.arange(n) / SR
    freq = f * (1 + sweep * t / d)
    ph = 2 * np.pi * np.cumsum(freq) / SR
    if kind == "sine":
        w = np.sin(ph)
    elif kind == "tri":
        w = 2 / np.pi * np.arcsin(np.sin(ph))
    elif kind == "square":
        w = np.sign(np.sin(ph)) * 0.5
    else:
        w = np.random.default_rng(int(f)).uniform(-1, 1, n)
    return w * env(n, a, r)


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[: len(p)] += p
    return out


def seq(*parts, gap=0.0):
    out = []
    for p in parts:
        out.append(p)
        if gap:
            out.append(np.zeros(int(SR * gap)))
    return np.concatenate(out)


def bell(f, d=0.6):
    return mix(tone(f, d, r=d / 3), 0.4 * tone(f * 2.76, d, r=d / 5), 0.2 * tone(f * 5.4, d, r=d / 8))


def noise(d, r=0.1, lp=0.0):
    n = int(SR * d)
    w = np.random.default_rng(7).uniform(-1, 1, n)
    if lp:
        k = int(lp)
        w = np.convolve(w, np.ones(k) / k, mode="same")
    return w * env(n, 0.002, r)


SFX = {
    "ui_tap": lambda: tone(880, 0.08, "tri", r=0.03),
    "ui_tab": lambda: mix(tone(660, 0.12, "tri", r=0.05), 0.5 * tone(990, 0.12, r=0.04)),
    "ui_popup_open": lambda: tone(520, 0.22, "sine", r=0.1, sweep=0.6),
    "ui_ult": lambda: mix(tone(300, 0.5, "square", r=0.2, sweep=1.5), 0.4 * noise(0.4, 0.2, 20)),
    "ui_upgrade": lambda: seq(bell(660, 0.15), bell(880, 0.15), bell(1320, 0.3)),
    "afk_claim": lambda: seq(*[bell(f, 0.12) for f in (784, 988, 1175, 1568)]),
    "reward_claim": lambda: seq(bell(1047, 0.12), bell(1568, 0.35)),
    "summon_charge": lambda: mix(tone(110, 1.2, "tri", a=0.8, r=1.0, sweep=2.0), 0.3 * noise(1.2, 1.0, 40)),
    "summon_burst_common": lambda: mix(noise(0.5, 0.15, 10), bell(523, 0.5)),
    "summon_burst_rare": lambda: mix(noise(0.6, 0.18, 10), bell(659, 0.6), 0.6 * bell(988, 0.6)),
    "summon_burst_epic": lambda: mix(noise(0.7, 0.2, 8), bell(784, 0.8), 0.6 * bell(1175, 0.8)),
    "summon_burst_legendary": lambda: mix(noise(0.9, 0.25, 6), bell(880, 1.2), 0.7 * bell(1319, 1.2), 0.5 * bell(1760, 1.2)),
    "summon_legendary": lambda: seq(*[bell(f, 0.18) for f in (523, 659, 784, 1047, 1319, 1568)]),
    "battle_victory": lambda: seq(bell(523, 0.2), bell(659, 0.2), bell(784, 0.2), bell(1047, 0.8)),
    "battle_defeat": lambda: seq(tone(330, 0.35, "tri", r=0.3), tone(262, 0.35, "tri", r=0.3), tone(196, 0.9, "tri", r=0.6)),
    "hit_blade": lambda: mix(noise(0.18, 0.05, 3), 0.5 * tone(1400, 0.1, r=0.03, sweep=-0.5)),
    "hit_blunt": lambda: mix(noise(0.25, 0.08, 30), tone(90, 0.25, r=0.1, sweep=-0.4)),
    "cast_moon": lambda: mix(bell(740, 0.5), 0.5 * tone(370, 0.5, r=0.3, sweep=0.3)),
    "cast_heal": lambda: seq(bell(988, 0.12), bell(1319, 0.3)),
    "cast_light": lambda: mix(tone(1200, 0.4, r=0.2, sweep=0.5), 0.4 * bell(1800, 0.4)),
    "cast_roots": lambda: mix(noise(0.4, 0.2, 60), tone(140, 0.4, "tri", r=0.25)),
    "cast_wave": lambda: noise(0.6, 0.3, 25) * np.sin(np.linspace(0, np.pi, int(SR * 0.6))),
    "cast_dash": lambda: noise(0.25, 0.08, 4) * np.linspace(0.2, 1, int(SR * 0.25)),
    "ult_eclipse": lambda: mix(tone(80, 1.2, "square", a=0.3, r=0.8, sweep=0.5), bell(440, 1.2), 0.4 * noise(1.2, 0.6, 30)),
    "ult_dawn": lambda: mix(*[0.5 * bell(f, 1.2) for f in (523, 659, 784, 1047)]),
    "ult_forest": lambda: mix(noise(1.0, 0.5, 80), tone(110, 1.0, "tri", a=0.2, r=0.6)),
    "ult_storm": lambda: mix(noise(1.2, 0.7, 2), tone(60, 1.2, "square", r=0.8)),
}


def chord_loop(root_hz, progression, bpm, bars, bright):
    """Boucle d'ambiance : nappe d'accords + arpège de cloches (fondue aux extrémités)."""
    beat = 60 / bpm
    out = np.zeros(int(SR * beat * 4 * bars))
    for b in range(bars):
        deg = progression[b % len(progression)]
        base = root_hz * 2 ** (deg / 12)
        start = int(SR * beat * 4 * b)
        for iv in (0, 3 if deg % 2 else 4, 7):
            pad = 0.18 * tone(base * 2 ** (iv / 12), beat * 4, "tri", a=beat, r=beat * 3)
            out[start:start + len(pad)] += pad[: len(out) - start]
        for i in range(8):
            f = base * 2 ** ([0, 7, 12, 16, 19, 16, 12, 7][i] / 12) * (2 if bright else 1)
            s = int(start + SR * beat * i / 2)
            note = 0.12 * bell(f, beat * 1.5)
            end = min(len(out), s + len(note))
            out[s:end] += note[: end - s]
    fade = int(SR * 0.05)
    out[:fade] *= np.linspace(0, 1, fade)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out


def write_wav(path, data):
    data = data / max(1e-6, np.max(np.abs(data))) * 0.8
    pcm = (data * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    table = {}
    sfx_dir = os.path.join(ROOT, "assets/audio/sfx")
    mus_dir = os.path.join(ROOT, "assets/audio/music")
    os.makedirs(sfx_dir, exist_ok=True)
    os.makedirs(mus_dir, exist_ok=True)
    for sid, fn in SFX.items():
        write_wav(os.path.join(sfx_dir, f"PLACEHOLDER_{sid}.wav"), fn())
        table[sid] = f"res://assets/audio/sfx/{sid}.wav"
    for mid, args in {"music_home": (220.0, [0, 5, 3, 7], 72, 8, False), "music_battle": (196.0, [0, 3, 5, 7], 112, 8, True)}.items():
        tmp = os.path.join(mus_dir, f"{mid}.tmp.wav")
        write_wav(tmp, chord_loop(*args))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-c:a", "libvorbis", "-q:a", "3",
                        os.path.join(mus_dir, f"PLACEHOLDER_{mid}.ogg")], check=True)
        os.remove(tmp)
        table[mid] = f"res://assets/audio/music/{mid}.ogg"
    with open(os.path.join(ROOT, "data/config/audio.json"), "w") as f:
        json.dump({"$comment": "ID de son -> fichier final (PLACEHOLDER_ utilisé tant qu'il manque). Généré par tools/gen_audio_placeholders.py.", "sounds": table}, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"Sons générés : {len(SFX)} effets, 2 musiques")
