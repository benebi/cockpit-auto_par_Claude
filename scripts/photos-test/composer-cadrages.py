"""Photos mal cadrées composées à partir des rendus de corpus-ateliers et corpus-papiers : pages coupées, deux papiers côte à côte.

Usage : python3 composer-cadrages.py <rendus ateliers> <rendus papiers> <sortie>
(rendus produits par rendre-corpus-ateliers.mjs et rendre-corpus-papiers.mjs ; puis degrader.py <sortie> <photos> net,biais,basse-def,flou).
Deux papiers sur une même photo doivent rester « non reconnus » : leurs dates, montants et kilométrages se mélangeraient.
"""
import json, os, sys
from PIL import Image

A, P, S = (os.path.join(d, '') for d in sys.argv[1:4])
os.makedirs(S, exist_ok=True)
va = json.load(open(A + 'verite.json')); vp = json.load(open(P + 'verite.json'))
verite = {}

def coupe(src, v, nom, part, garder):
    im = Image.open(src); w, h = im.size
    im.crop((0, 0, w, int(h * part))).save(f'{S}{nom}.png')
    verite[nom] = {k: x for k, x in v.items() if k in garder}

def cote(a, b, nom):
    i1, i2 = Image.open(a), Image.open(b)
    im = Image.new('RGB', (i1.width + i2.width, max(i1.height, i2.height)), 'white')
    im.paste(i1, (0, 0)); im.paste(i2, (i1.width, 0)); im.save(f'{S}{nom}.png')
    verite[nom] = {'type': 'inconnu'}

# Page coupée en bas : le total est perdu, plaque, date et kilométrage restent.
coupe(A + 'at-freins-ar.png', va['at-freins-ar'], 'cad-freins-coupe', 0.33, ['type', 'plaque', 'date', 'km'])
coupe(A + 'at-distribution.png', va['at-distribution'], 'cad-distribution-coupe', 0.30, ['type', 'plaque', 'date', 'km'])
# Page coupée à droite.
im = Image.open(A + 'at-concession.png'); im.crop((0, 0, int(im.width * 0.62), im.height)).save(f'{S}cad-concession-droite.png')
verite['cad-concession-droite'] = {'type': 'facture'}
cote(A + 'at-freins-ar.png', P + 'pap-assurance-provisoire.png', 'cad-facture-et-attestation')
cote(P + 'pap-carte-grise-barree.png', A + 'at-pneus-hiver.png', 'cad-carte-grise-et-facture')
cote(A + 'at-clim.png', A + 'at-carrosserie.png', 'cad-deux-factures')
json.dump(verite, open(S + 'verite.json', 'w'), indent=1)
print(f'{len(verite)} photos')
