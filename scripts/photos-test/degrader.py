"""Transforme un document propre en « photo de téléphone » réaliste.

Perspective (prise de biais), rotation, papier posé sur une table, éclairage inégal et ombre portée,
flou de bougé ou de mise au point, bruit de capteur, compression JPEG, et parfois photo en paysage
(document tourné de 90°). Déterministe (graine) pour que les tests restent stables.

Usage : python3 degrader.py <dossier_propres> <dossier_sortie>
"""
import sys, os, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

def coeffs_perspective(src, dst):
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    a = np.array(m, dtype=float)
    b = np.array(src, dtype=float).reshape(8)
    return np.linalg.solve(a, b).tolist()

def table(w, h, rng):
    # Fond de table : bois sombre ou nappe grise, avec texture.
    base = rng.choice([(92, 64, 44), (70, 70, 74), (150, 130, 110), (40, 44, 52)])
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    veines = (np.sin(x * rng.uniform(20, 60) + np.sin(y * 7) * 2) * 10)
    img = np.stack([np.full((h, w), c, float) + veines for c in base], -1)
    img += np.random.default_rng(rng.randint(0, 9999)).normal(0, 6, img.shape)
    return np.clip(img, 0, 255)

def photographier(propre, rng, scenario):
    doc = propre.convert('RGB')
    # Papier légèrement crème.
    papier = np.asarray(doc, float) * np.array([1.0, 0.985, 0.95])
    doc = Image.fromarray(np.clip(papier, 0, 255).astype(np.uint8))
    dw, dh = doc.size
    W, H = int(dw * 1.25), int(dh * 1.2)
    fond = Image.fromarray(table(W, H, rng).astype(np.uint8))
    # Coins du document dans la photo : perspective plus ou moins forte.
    biais = scenario['biais']
    ox, oy = (W - dw) / 2, (H - dh) / 2
    j = lambda: rng.uniform(-biais, biais) * dw
    dst = [(ox + j(), oy + j()), (ox + dw + j(), oy + j()), (ox + dw + j(), oy + dh + j()), (ox + j(), oy + dh + j())]
    # Rotation d'ensemble.
    ang = np.radians(scenario['rotation'])
    cx, cy = W / 2, H / 2
    dst = [((x - cx) * np.cos(ang) - (y - cy) * np.sin(ang) + cx, (x - cx) * np.sin(ang) + (y - cy) * np.cos(ang) + cy) for x, y in dst]
    src = [(0, 0), (dw, 0), (dw, dh), (0, dh)]
    c = coeffs_perspective(src, dst)
    masque = Image.new('L', doc.size, 255).transform((W, H), Image.PERSPECTIVE, c, Image.BILINEAR)
    plie = doc.transform((W, H), Image.PERSPECTIVE, c, Image.BICUBIC)
    photo = Image.composite(plie, fond, masque)
    a = np.asarray(photo, float)
    # Éclairage : dégradé (lampe sur le côté) et ombre de la main ou du téléphone.
    yy, xx = np.mgrid[0:H, 0:W]
    lum = 1 - scenario['eclairage'] * ((xx / W) * rng.uniform(0.5, 1) + (yy / H) * rng.uniform(0, 0.6))
    if scenario['ombre']:
        ombre = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(ombre)
        x0 = rng.uniform(0.45, 0.7) * W
        d.polygon([(x0, H), (x0 + 0.25 * W, 0.55 * H), (W, 0.5 * H), (W, H)], fill=110)
        ombre = np.asarray(ombre.filter(ImageFilter.GaussianBlur(60)), float) / 255
        lum = lum * (1 - ombre * 0.55)
    a = a * lum[..., None]
    # Balance des blancs un peu chaude ou froide.
    a = a * np.array(rng.choice([[1.04, 1.0, 0.92], [0.95, 1.0, 1.06], [1, 1, 1]]))
    photo = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if scenario['flou']:
        photo = photo.filter(ImageFilter.GaussianBlur(scenario['flou']))
    if scenario.get('bouge'):
        k = scenario['bouge']
        noyau = [0] * (k * k)
        for i in range(k):
            noyau[i * k + i] = 1
        photo = photo.filter(ImageFilter.Kernel((k, k), noyau, scale=k))
    a = np.asarray(photo, float)
    a += np.random.default_rng(rng.randint(0, 9999)).normal(0, scenario['bruit'], a.shape)
    photo = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    # Résolution d'un téléphone (côté long ~ 2000 à 4000 px).
    echelle = scenario['cote'] / max(photo.size)
    photo = photo.resize((int(photo.width * echelle), int(photo.height * echelle)), Image.LANCZOS)
    if scenario.get('paysage'):
        photo = photo.rotate(90, expand=True)
    return photo

SCENARIOS = {
    'net': dict(biais=0.02, rotation=1.5, eclairage=0.15, ombre=False, flou=0, bruit=3, cote=2400),
    'biais': dict(biais=0.07, rotation=-6, eclairage=0.3, ombre=True, flou=0.8, bruit=5, cote=2000),
    'flou': dict(biais=0.04, rotation=3, eclairage=0.25, ombre=False, flou=2.0, bouge=3, bruit=6, cote=1800),
    'sombre': dict(biais=0.05, rotation=-3, eclairage=0.55, ombre=True, flou=1.0, bruit=9, cote=2200),
    'paysage': dict(biais=0.04, rotation=2, eclairage=0.2, ombre=False, flou=0.6, bruit=4, cote=2400, paysage=True),
}

if __name__ == '__main__':
    entree, sortie = sys.argv[1], sys.argv[2]
    os.makedirs(sortie, exist_ok=True)
    for nom in sorted(os.listdir(entree)):
        if not nom.endswith('.png'):
            continue
        propre = Image.open(os.path.join(entree, nom))
        for s, params in SCENARIOS.items():
            rng = random.Random(f'{nom}-{s}')
            photo = photographier(propre, rng, params)
            photo.save(os.path.join(sortie, f'{nom[:-4]}--{s}.jpg'), quality=rng.choice([72, 80, 86]))
    print('ok')
