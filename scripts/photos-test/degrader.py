"""Transforme un document propre en « photo de téléphone » réaliste.

Perspective (prise de biais), rotation, papier posé sur une table, éclairage inégal et ombre portée,
flou de bougé ou de mise au point, bruit de capteur, compression JPEG, et parfois photo en paysage
(document tourné de 90°). Déterministe (graine) pour que les tests restent stables.

Usage : python3 degrader.py <dossier_propres> <dossier_sortie> [nombre de scénarios tirés | noms séparés par des virgules]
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

def table(w, h, rng, claire=False):
    # Fond de table : bois sombre ou nappe grise, avec texture ; `claire` : bureau blanc, bois clair ou drap.
    base = rng.choice([(92, 64, 44), (70, 70, 74), (150, 130, 110), (40, 44, 52)])
    if claire:
        base = rng.choice([(226, 222, 214), (205, 186, 160), (198, 202, 208)])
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
    if scenario.get('thermique'):
        # Ticket thermique passé : encre grise, plus pâle encore par bandes verticales.
        t = np.asarray(doc, float)
        bandes = 1 - 0.35 * (np.sin(np.arange(t.shape[1]) / rng.uniform(60, 140) + rng.uniform(0, 6)) > 0.6)
        t = 255 - (255 - t) * scenario['thermique'] * bandes[None, :, None]
        doc = Image.fromarray(np.clip(t, 0, 255).astype(np.uint8))
    if scenario.get('froisse'):
        # Papier froissé ou ondulé : petites ondulations du texte.
        a = np.asarray(doc)
        h0, w0 = a.shape[:2]
        yy, xx = np.mgrid[0:h0, 0:w0]
        amp = scenario['froisse']
        dx = amp * np.sin(yy / rng.uniform(90, 160) + rng.uniform(0, 6)) + amp * 0.6 * np.sin(xx / rng.uniform(200, 320))
        dy = amp * np.sin(xx / rng.uniform(110, 190) + rng.uniform(0, 6))
        sx = np.clip(xx + dx, 0, w0 - 1).astype(int)
        sy = np.clip(yy + dy, 0, h0 - 1).astype(int)
        doc = Image.fromarray(a[sy, sx])
        if amp > 8:
            # Papier vraiment froissé : les bosses prennent la lumière, les creux sont à l'ombre.
            relief = 1 + 0.10 * np.sin(yy / rng.uniform(40, 70) + xx / rng.uniform(90, 150)) + 0.07 * np.sin(xx / rng.uniform(35, 60) - yy / rng.uniform(120, 200))
            doc = Image.fromarray(np.clip(np.asarray(doc, float) * relief[..., None], 0, 255).astype(np.uint8))
    if scenario.get('pli'):
        # Feuille pliée en trois puis dépliée : chaque volet reçoit la lumière autrement, les plis font un trait sombre.
        a = np.asarray(doc, float)
        h0 = a.shape[0]
        for i, y0 in enumerate((0, h0 // 3, 2 * h0 // 3)):
            a[y0:y0 + h0 // 3 + 1] *= (0.86, 1.0, 0.9)[(i + rng.randint(0, 2)) % 3]
        for y0 in (h0 // 3, 2 * h0 // 3):
            y0 += rng.randint(-20, 20)
            for d, f in ((-3, 0.9), (-2, 0.78), (-1, 0.6), (0, 0.5), (1, 0.7), (2, 1.08), (3, 1.05)):
                a[y0 + d] *= f
        doc = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    dw, dh = doc.size
    marge = scenario.get('marge', (1.25, 1.2))
    W, H = int(dw * marge[0]), int(dh * marge[1])
    fond = Image.fromarray(table(W, H, rng, scenario.get('table_claire', False)).astype(np.uint8))
    if scenario.get('ecran'):
        # Document affiché sur un écran d'ordinateur : cadre noir autour, pas de table.
        fond = Image.new('RGB', (W, H), (14, 14, 16))
    if scenario.get('fond_charge'):
        # Bureau encombré : une autre feuille dépasse sous le document, une enveloppe et un objet sombre traînent à côté.
        d = ImageDraw.Draw(fond)
        x0, y0 = rng.uniform(-0.05, 0.1) * W, rng.uniform(0.05, 0.5) * H
        t = rng.uniform(-0.15, 0.15)
        coin = lambda u, v: (x0 + u * np.cos(t) - v * np.sin(t), y0 + u * np.sin(t) + v * np.cos(t))
        d.polygon([coin(0, 0), coin(0.75 * W, 0), coin(0.75 * W, 0.5 * H), coin(0, 0.5 * H)], fill=(236, 234, 226))
        for k in range(12):
            d.line([coin(0.04 * W, (0.05 + 0.035 * k) * H), coin(0.7 * W, (0.05 + 0.035 * k) * H)], fill=(120, 120, 120), width=3)
        d.rectangle([W * 0.86, H * 0.7, W * 1.05, H * 0.93], fill=(206, 190, 150))
        d.rounded_rectangle([W * 0.88, H * 0.05, W * 0.99, H * 0.3], radius=18, fill=(22, 22, 26))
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
    if scenario.get('ombre_nette'):
        # Ombre du téléphone ou du bras, au bord net, en travers de la feuille.
        o = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(o)
        x0, x1 = rng.uniform(0.2, 0.5) * W, rng.uniform(0.5, 0.8) * W
        d.polygon([(x0, H), (x0 + 0.05 * W, 0.45 * H), (x1, 0.4 * H), (x1 + 0.08 * W, H)], fill=255)
        o = np.asarray(o.filter(ImageFilter.GaussianBlur(6)), float) / 255
        lum = lum * (1 - o * scenario['ombre_nette'])
    a = a * lum[..., None]
    if scenario.get('doigt'):
        # Le pouce qui tient la feuille : il déborde sur le bas ou le côté du document.
        o = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(o)
        if rng.random() < 0.5:
            x0 = rng.uniform(0.25, 0.7) * W
            d.rounded_rectangle([x0, H - 0.17 * H, x0 + 0.1 * W, H + 0.1 * H], radius=int(0.05 * W), fill=255)
        else:
            y0 = rng.uniform(0.35, 0.7) * H
            d.rounded_rectangle([-0.1 * W, y0, 0.2 * W, y0 + 0.075 * H], radius=int(0.035 * H), fill=255)
        o = np.asarray(o.filter(ImageFilter.GaussianBlur(4)), float)[..., None] / 255
        peau = np.array(rng.choice([(214, 168, 140), (176, 124, 96), (120, 82, 62)]), float) * lum[..., None]
        a = a * (1 - o) + peau * o
    if scenario.get('reflet'):
        # Reflet du flash ou d'une lampe sur un papier brillant.
        cx, cy = rng.uniform(0.3, 0.7) * W, rng.uniform(0.25, 0.6) * H
        r2 = ((xx - cx) / (0.18 * W)) ** 2 + ((yy - cy) / (0.12 * H)) ** 2
        a = a + (140 if scenario['reflet'] is True else scenario['reflet']) * np.exp(-r2)[..., None]
    if scenario.get('penombre'):
        # Pièce très sombre : toute la photo manque de lumière.
        a = a * scenario['penombre']
    if scenario.get('ecran'):
        # Écran photographié : trame des pixels qui bat avec le capteur (moiré), teinte froide.
        p1, p2 = rng.uniform(2.6, 3.4), rng.uniform(2.6, 3.4)
        a = a * (1 + scenario['ecran'] * np.sin(2 * np.pi * xx / p1 + yy / 37.0) * np.sin(2 * np.pi * yy / p2 + xx / 53.0))[..., None] * np.array([0.93, 0.98, 1.08])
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

SCENARIOS.update({
    'froisse': dict(biais=0.04, rotation=2, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, froisse=5),
    'reflet': dict(biais=0.05, rotation=-2, eclairage=0.2, ombre=False, flou=0.6, bruit=4, cote=2200, reflet=True),
    'basse-def': dict(biais=0.04, rotation=3, eclairage=0.2, ombre=False, flou=0.8, bruit=5, cote=1300),
    'nuit': dict(biais=0.05, rotation=-4, eclairage=0.6, ombre=True, flou=1.3, bruit=14, cote=2000),
    'plein-cadre': dict(biais=0.015, rotation=1, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2400, marge=(0.94, 0.95)),
    # Défauts courants des vraies photos de téléphone.
    'doigt': dict(biais=0.04, rotation=2, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, doigt=True, marge=(1.12, 1.1)),
    'pli': dict(biais=0.04, rotation=-2, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, pli=True),
    'ombre-nette': dict(biais=0.04, rotation=2, eclairage=0.3, ombre=False, flou=0.7, bruit=5, cote=2200, ombre_nette=0.5),
    'perspective': dict(biais=0.13, rotation=-4, eclairage=0.3, ombre=False, flou=0.8, bruit=5, cote=2200, marge=(1.35, 1.3)),
    'compresse': dict(biais=0.04, rotation=2, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=1500, qualite=28),
    'ombre-plein-cadre': dict(biais=0.015, rotation=1, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2400, marge=(0.94, 0.95), ombre_nette=0.5),
    'ombre-forte': dict(biais=0.05, rotation=-3, eclairage=0.3, ombre=False, flou=0.8, bruit=6, cote=2200, ombre_nette=0.7),
    'doigt-pli-biais': dict(biais=0.08, rotation=5, eclairage=0.35, ombre=True, flou=0.9, bruit=6, cote=2000, doigt=True, pli=True, marge=(1.15, 1.12), qualite=45),
    'table-claire': dict(biais=0.04, rotation=3, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, table_claire=True),
    'coupe': dict(biais=0.03, rotation=4, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, marge=(1.02, 1.0)),
    'fond-charge': dict(biais=0.04, rotation=3, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, fond_charge=True),
    'reflet-ombre': dict(biais=0.05, rotation=-3, eclairage=0.3, ombre=False, flou=0.7, bruit=5, cote=2200, reflet=True, ombre_nette=0.45),
    'tres-flou': dict(biais=0.04, rotation=2, eclairage=0.25, ombre=False, flou=2.6, bouge=5, bruit=6, cote=1800),
})

# Défauts qu'un conseil à la prise de vue peut éviter : feuille trop loin, reflet franc, pièce trop sombre.
SCENARIOS.update({
    'loin': dict(biais=0.03, rotation=3, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2600, marge=(2.6, 2.4)),
    'tres-loin': dict(biais=0.03, rotation=-3, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=3000, marge=(3.6, 3.4)),
    'minuscule': dict(biais=0.03, rotation=2, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=3000, marge=(5.0, 4.6)),
    'reflet-fort': dict(biais=0.05, rotation=-2, eclairage=0.2, ombre=False, flou=0.6, bruit=4, cote=2200, reflet=320),
    'penombre': dict(biais=0.04, rotation=2, eclairage=0.3, ombre=False, flou=0.8, bruit=10, cote=2200, penombre=0.3),
    'noir': dict(biais=0.04, rotation=2, eclairage=0.3, ombre=False, flou=0.8, bruit=12, cote=2200, penombre=0.15),
})
# Cas durs : papier vraiment froissé, plié et tenu du pouce, document photographié sur un écran, ticket thermique passé.
SCENARIOS.update({
    'froisse-fort': dict(biais=0.05, rotation=3, eclairage=0.3, ombre=False, flou=0.8, bruit=6, cote=2200, froisse=11),
    'pli-doigt': dict(biais=0.05, rotation=-3, eclairage=0.3, ombre=False, flou=0.8, bruit=6, cote=2200, pli=True, doigt=True, marge=(1.12, 1.1)),
    'ecran': dict(biais=0.03, rotation=2, eclairage=0.1, ombre=False, flou=0.7, bruit=5, cote=2400, ecran=0.10, reflet=60, marge=(1.12, 1.1)),
    'thermique': dict(biais=0.04, rotation=2, eclairage=0.25, ombre=False, flou=0.7, bruit=6, cote=2200, thermique=0.4),
})
# Conditions réelles cumulées : de travers avec l'ombre du téléphone et le pouce, reflet de plafonnier sur une feuille inclinée,
# pénombre de voiture le soir avec un pli.
SCENARIOS.update({
    'travers-ombre-doigt': dict(biais=0.12, rotation=-5, eclairage=0.35, ombre=False, flou=0.8, bruit=6, cote=2200, ombre_nette=0.55, doigt=True, marge=(1.3, 1.25)),
    'reflet-incline': dict(biais=0.12, rotation=4, eclairage=0.25, ombre=False, flou=0.7, bruit=5, cote=2200, reflet=220, marge=(1.3, 1.25)),
    'habitacle-soir': dict(biais=0.06, rotation=3, eclairage=0.35, ombre=False, flou=1.1, bruit=12, cote=2000, penombre=0.35, pli=True),
})
DURS = {'froisse-fort', 'pli-doigt', 'ecran', 'thermique'}
CONSEILS = {'loin', 'tres-loin', 'minuscule', 'reflet-fort', 'penombre', 'noir'}

REELS = {'doigt', 'pli', 'ombre-nette', 'perspective', 'compresse', 'ombre-plein-cadre', 'ombre-forte', 'doigt-pli-biais', 'table-claire', 'coupe', 'fond-charge', 'reflet-ombre'}

if __name__ == '__main__':
    entree, sortie = sys.argv[1], sys.argv[2]
    os.makedirs(sortie, exist_ok=True)
    for nom in sorted(os.listdir(entree)):
        if not nom.endswith('.png'):
            continue
        propre = Image.open(os.path.join(entree, nom))
        graine = os.environ.get('GRAINE', '')
        tirage = random.Random(nom + graine)
        # Troisième argument : un nombre (tirage de N scénarios) ou une liste de noms séparés par des virgules.
        choix = sys.argv[3] if len(sys.argv) > 3 else ''
        # Le tirage au hasard garde les 11 scénarios d'origine : les jeux de référence ne changent pas.
        noms = list(SCENARIOS) if not choix else tirage.sample([n for n in SCENARIOS if n not in REELS and n not in CONSEILS and n not in DURS], int(choix)) if choix.isdigit() else choix.split(',')
        for s in noms:
            params = SCENARIOS[s]
            rng = random.Random(f'{nom}-{s}{graine}')
            photo = photographier(propre, rng, params)
            photo.save(os.path.join(sortie, f'{nom[:-4]}--{s}.jpg'), quality=params.get('qualite') or rng.choice([72, 80, 86]))
    print('ok')
