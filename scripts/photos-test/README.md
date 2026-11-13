# Photos de test réalistes

Documents fictifs (avis de contravention, carte grise, facture, contrôle technique, attestation d'assurance, facture à ancienne plaque)
rendus en HTML puis « photographiés » : perspective, rotation, table en fond, ombre, flou, bruit, JPEG, mode paysage.

```sh
NODE_PATH=$(npm root -g) node scripts/photos-test/rendre.mjs /tmp/propres   # Playwright
python3 scripts/photos-test/degrader.py /tmp/propres /tmp/photos            # Pillow + numpy
```

Une sélection est gardée dans `tests/fixtures/photos/` et lue par `tests/photos.test.ts` (OCR local complet).
Sur les 30 photos générées : type reconnu 30/30, plaque juste 27/30, VIN 5/5 (avant ce travail : plaque 6/30).

## Banc d'essai élargi

Documents tirés au hasard (6 types, polices, tailles, libellés et mises en page variés, tampons), avec la vérité de chaque champ
(type, plaque, VIN, date, montant, kilométrage), puis photographiés selon 11 scénarios (froissé, reflet, nuit, basse
définition, plein cadre, très flou…). Le banc lit toutes les photos en parallèle et compte les champs justes.

```sh
NODE_PATH=$(npm root -g) node scripts/photos-test/rendre-corpus.mjs /tmp/cp 6      # 6 documents par type + verite.json
python3 scripts/photos-test/degrader.py /tmp/cp /tmp/cph 4                         # 4 scénarios tirés au hasard par document
npx tsx scripts/photos-test/banc.ts /tmp/cph /tmp/cp/verite.json 4                 # 4 lecteurs en parallèle
```

Sur 144 photos (36 documents) : 60,6 % des champs justes au départ, 78,4 % aujourd'hui, et 87,8 % hors photos très floues
(type 91 %, plaque 73 %, VIN 64 %, date 78 %, montant 75 %, km 79 %). Les photos très floues restent hors de portée de tesseract.

Le corpus compte aussi des avis de paiement de stationnement (FPS) et des documents « étrangers » (courrier de banque
qui cite le certificat d'immatriculation, ticket de péage, déclaration de cession, prospectus) qui doivent rester
« non reconnus ». Le banc compte à part les **faux types** (type affirmé mais faux), le pire défaut : sur 192 photos,
31 faux types avant le classement prudent (dont tous les FPS pris pour des cartes grises), 0 après.
