"""Photos de tableau de bord tirées des rendus de compteurs.mjs : python3 degrader-compteur.py <rendus> <sortie> [scénarios]
Scénarios : net, biais, reflet, nuit, flou, bouge, loin, basse-def, reflet-fort, angle, moire, nuit-bouge. Défauts tirés d'après le nom du fichier (GRAINE= pour varier)."""
import os, sys, random, zlib
import numpy as np
from PIL import Image, ImageFilter

def coeffs(src, dst):
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    return np.linalg.solve(np.array(m, float), np.array([c for p in src for c in p], float))

def photographier(img, rng, s):
    w, h = img.size
    a = np.asarray(img.convert('RGB')).astype(float)
    # Le tableau de bord n'occupe qu'une partie de la photo : habitacle sombre autour.
    marge = s.get('marge', 1.15)
    W, H = int(w * marge), int(h * marge)
    fond = np.full((H, W, 3), rng.uniform(15, 45))
    fond += np.random.default_rng(rng.randint(0, 9999)).normal(0, 6, fond.shape)
    ox, oy = (W - w) // 2, (H - h) // 2
    fond[oy:oy + h, ox:ox + w] = a
    photo = Image.fromarray(np.clip(fond, 0, 255).astype(np.uint8))
    b = s.get('biais', 0.03)
    j = lambda: rng.uniform(-b, b)
    src = [(0, 0), (W, 0), (W, H), (0, H)]
    dst = [(W * j(), H * j()), (W * (1 + j()), H * j()), (W * (1 + j()), H * (1 + j())), (W * j(), H * (1 + j()))]
    photo = photo.transform((W, H), Image.PERSPECTIVE, tuple(coeffs(src, dst)), Image.BICUBIC, fillcolor=(20, 20, 20))
    photo = photo.rotate(rng.uniform(-s.get('rotation', 3), s.get('rotation', 3)), Image.BICUBIC, fillcolor=(20, 20, 20))
    a = np.asarray(photo).astype(float)
    yy, xx = np.mgrid[0:H, 0:W]
    if s.get('reflet'):
        # Reflet de vitre : tache claire et large traînée oblique sur le verre du combiné.
        cx, cy = rng.uniform(0.3, 0.7) * W, rng.uniform(0.3, 0.7) * H
        r2 = ((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (0.12 * W) ** 2)
        bande = np.exp(-((xx - yy * rng.uniform(0.3, 1) - rng.uniform(0, W * 0.6)) ** 2) / (2 * (0.05 * W) ** 2))
        a = a + s['reflet'] * np.exp(-r2)[..., None] + 0.5 * s['reflet'] * bande[..., None]
    if s.get('moire'):
        # Moiré d'écran photographié : franges obliques de luminosité et trame fine.
        ang = rng.uniform(0.2, 1.2)
        f = rng.uniform(0.02, 0.05)
        a = a * (1 + s['moire'] * np.sin(f * (xx * np.cos(ang) + yy * np.sin(ang))))[..., None]
        a = a * (1 - 0.12 * ((xx % 3 == 0) | (yy % 3 == 0)))[..., None]
    if s.get('nuit'):
        a = a * s['nuit']
    a += np.random.default_rng(rng.randint(0, 9999)).normal(0, s.get('bruit', 4), a.shape)
    photo = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if s.get('flou'):
        photo = photo.filter(ImageFilter.GaussianBlur(s['flou']))
    if s.get('bouge'):
        k = s['bouge']
        a = np.asarray(photo).astype(float)
        photo = Image.fromarray(np.clip(sum(np.roll(a, d, axis=1) for d in range(-(k // 2), k // 2 + 1)) / (2 * (k // 2) + 1), 0, 255).astype(np.uint8))
    cote = s.get('cote', 1600)
    e = cote / max(photo.size)
    return photo.resize((int(photo.size[0] * e), int(photo.size[1] * e)), Image.LANCZOS)

SCENARIOS = {
    'net': {},
    'biais': {'biais': 0.1, 'rotation': 10},
    'reflet': {'reflet': 120},
    'nuit': {'nuit': 0.35, 'bruit': 10, 'flou': 0.8},
    'flou': {'flou': 3.2},
    'bouge': {'bouge': 9},
    'loin': {'marge': 2.4, 'cote': 1600},
    'basse-def': {'cote': 800},
    'reflet-fort': {'reflet': 210, 'biais': 0.06},
    'angle': {'biais': 0.17, 'rotation': 6},
    'moire': {'moire': 0.3, 'flou': 0.6},
    'nuit-bouge': {'nuit': 0.45, 'bruit': 12, 'bouge': 5},
}

if __name__ == '__main__':
    rendus, sortie = sys.argv[1], sys.argv[2]
    noms = sys.argv[3].split(',') if len(sys.argv) > 3 else list(SCENARIOS)
    os.makedirs(sortie, exist_ok=True)
    for f in sorted(os.listdir(rendus)):
        if not f.endswith('.png'):
            continue
        img = Image.open(os.path.join(rendus, f))
        for s in noms:
            rng = random.Random(zlib.crc32(f'{f}{s}{os.environ.get("GRAINE", "")}'.encode()))
            photographier(img, rng, SCENARIOS[s]).save(os.path.join(sortie, f'{f[:-4]}--{s}.jpg'), quality=88)
