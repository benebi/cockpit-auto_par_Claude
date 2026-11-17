"""Deux papiers sur la même photo, posés l'un sur l'autre ou côte à côte en se chevauchant : un ticket sur une facture, une
carte grise sous une facture, deux factures qui se recouvrent, un PV de contrôle et la facture du centre.

Usage : python3 composer-superposes.py <rendus> <sortie>
<rendus> contient les sous-dossiers ateliers, papiers, tickets et ct produits par rendre-corpus-*.mjs ; ensuite
degrader.py <sortie> <photos> net,biais,flou,nuit.

Deux papiers lisibles sur une même photo restent « non reconnus » : leurs dates, montants et kilométrages se mélangeraient.
Quand le second papier ne montre qu'un bord (quelques mots coupés), la photo est celle du premier : elle garde son type et
ses valeurs encore visibles.
"""
import json, os, sys
from PIL import Image, ImageChops

R, S = (os.path.join(d, '') for d in sys.argv[1:3])
os.makedirs(S, exist_ok=True)
verites = {c: json.load(open(f'{R}{c}/verite.json')) for c in ('ateliers', 'papiers', 'tickets', 'ct')}
verite = {}
FOND = (88, 76, 64)

def papier(chemin):
    """Le papier seul, sans la marge blanche du rendu quand il est plus petit que la page (ticket)."""
    c, n = chemin.split('/')
    im = Image.open(f'{R}{c}/{n}.png').convert('RGB')
    if c == 'tickets':
        bbox = ImageChops.difference(im, Image.new('RGB', im.size, 'white')).getbbox()
        if bbox:
            x0, y0, x1, y1 = bbox
            im = im.crop((max(0, x0 - 30), max(0, y0 - 30), min(im.width, x1 + 30), min(im.height, y1 + 30)))
    return im, verites[c][n]

def poser(nom, elements, attendu):
    """elements : [(chemin, x, y, angle)] dans l'ordre de pose, le dernier dessus. Coordonnées en pixels du rendu."""
    ims = []
    for chemin, x, y, angle in elements:
        im, _ = papier(chemin)
        if angle:
            masque = Image.new('L', im.size, 255).rotate(angle, expand=True)
            im = im.rotate(angle, expand=True, fillcolor=FOND)
        else:
            masque = Image.new('L', im.size, 255)
        ims.append((im, masque, x, y))
    w = max(x + im.width for im, _, x, _ in ims) + 40
    h = max(y + im.height for im, _, _, y in ims) + 40
    toile = Image.new('RGB', (w, h), FOND)
    for im, masque, x, y in ims:
        # Ombre légère du papier du dessus sur celui du dessous.
        ombre = Image.new('RGB', im.size, (40, 36, 32))
        toile.paste(ombre, (x + 10, y + 12), masque.point(lambda v: v * 0.35))
        toile.paste(im, (x, y), masque)
    toile.save(f'{S}{nom}.png')
    verite[nom] = attendu

def garde(chemin, cles):
    _, v = papier(chemin)
    return {k: x for k, x in v.items() if k in cles}

INCONNU = {'type': 'inconnu'}
# Ticket de caisse posé au milieu d'une facture : les deux se lisent, rien ne doit être affirmé.
poser('sup-ticket-sur-facture', [('ateliers/at-concession', 0, 0, 0), ('tickets/tick-carburant-gazole', 520, 520, -8)], INCONNU)
poser('sup-ticket-recharge-sur-ct', [('ct/ct-deux-colonnes', 0, 0, 0), ('tickets/tick-recharge-borne', 600, 300, 6)], INCONNU)
# Deux factures qui se recouvrent à moitié, la seconde décalée vers la droite.
poser('sup-deux-factures-moitie', [('ateliers/at-freins-ar', 0, 0, 0), ('ateliers/at-pneus-hiver', 640, 90, 3)], INCONNU)
# Carte grise sous une facture : seul son haut dépasse (titulaire, plaque, VIN).
poser('sup-carte-grise-sous-facture', [('papiers/pap-carte-grise-colonnes', 0, 0, 0), ('ateliers/at-carrosserie', 60, 700, -2)], INCONNU)
# Le PV et la facture du centre de contrôle, posés ensemble à la sortie du centre.
poser('sup-pv-et-facture-centre', [('ct/ct-mineures-pied', 0, 0, -2), ('ct/ct-facture-centre', 900, 140, 4)], INCONNU)
# Deux tickets côte à côte qui se touchent.
poser('sup-deux-tickets', [('tickets/tick-vidange-colonnes', 0, 0, -3), ('tickets/tick-plaquettes-express', 560, 60, 4)], INCONNU)
# Attestation d'assurance à moitié sous un contrôle technique.
poser('sup-attestation-sous-ct', [('papiers/pap-assurance-provisoire', 0, 0, 0), ('ct/ct-critique', 520, 260, -3)], INCONNU)
# Seul un bord d'un second papier dépasse sous la facture : la photo est celle de la facture.
poser('sup-facture-bord-dessous', [('papiers/pap-resiliation', 1185, 120, 3), ('ateliers/at-distribution', 0, 0, 0)],
      garde('ateliers/at-distribution', ['type', 'plaque', 'date', 'km', 'montant']))
poser('sup-ct-bord-ticket', [('tickets/tick-lavage', 1150, 900, -10), ('ct/ct-contre-visite-ok', 0, 0, 0)],
      garde('ct/ct-contre-visite-ok', ['type', 'plaque', 'date', 'km', 'resultat', 'echeance']))
json.dump(verite, open(S + 'verite.json', 'w'), indent=1, ensure_ascii=False)
print(f'{len(verite)} photos')
