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
python3 scripts/photos-test/degrader.py /tmp/cp /tmp/cph doigt,pli,ombre-nette      # scénarios nommés : défauts courants des vraies photos
# (doigt, pli, ombre-nette, ombre-forte, ombre-plein-cadre, perspective, compresse, doigt-pli-biais ; hors tirage au hasard à cause du 3e argument)
npx tsx scripts/photos-test/banc.ts /tmp/cph /tmp/cp/verite.json 4                 # 4 lecteurs en parallèle
```

Sur 144 photos (36 documents) : 60,6 % des champs justes au départ, 78,4 % aujourd'hui, et 87,8 % hors photos très floues
(type 91 %, plaque 73 %, VIN 64 %, date 78 %, montant 75 %, km 79 %). Les photos très floues restent hors de portée de tesseract.

Le corpus compte aussi des avis de paiement de stationnement (FPS) et des documents « étrangers » (courrier de banque
qui cite le certificat d'immatriculation, ticket de péage, déclaration de cession, prospectus) qui doivent rester
« non reconnus ». Le banc compte à part les **faux types** (type affirmé mais faux), le pire défaut : sur 192 photos,
31 faux types avant le classement prudent (dont tous les FPS pris pour des cartes grises), 0 après.

## Documents d'entretien

Deux générateurs imitent ce qu'un garage ou un centre de contrôle imprime vraiment : `entretien` (facture de vidange, de freins,
de pneus ou de révision, avec références, quantités, majuscules sans accents, date sur deux chiffres ou en lettres, date de mise
en circulation et d'échéance de paiement comme pièges, « prochaine vidange à … ») et `ct` (procès-verbal en cases, libellé au-dessus
de la valeur, résultat donné par son code, limite de validité ou de contre-visite). Le banc compte pour eux quatre champs de plus :
`operations` (familles d'opérations reconnues), `prochain_km`, `resultat` et `echeance`.

Sur 64 photos de ces documents : 49,5 % des champs justes au départ, 71,5 % aujourd'hui (plus de 87 % hors photos floues et de nuit),
toujours 0 faux type. Les 192 photos d'origine passent de 81,1 % à 81,8 %.

Pour régler une règle d'extraction sans relire les photos (quelques secondes au lieu de plusieurs minutes) :

```sh
npx tsx scripts/photos-test/banc.ts --textes /tmp/cp/verite.json /tmp/banc-resultats.json
```

## Moteur PP-OCRv5

Depuis le 14/11/2026, les photos sont lues par PP-OCRv5 (PaddleOCR, modèles dans `modeles/paddle/`, exécutés par
onnxruntime-web en WebAssembly, sous Node comme sur le téléphone) ; tesseract ne sert plus que de secours.
`COCKPIT_MOTEUR_OCR=tesseract` rejoue le banc avec l'ancien moteur.

| Jeu | tesseract | PP-OCRv5 | Faux types |
|---|---|---|---|
| 192 photos d'origine | 81,8 % | 91,2 % | 0 |
| 64 photos de documents d'entretien | 71,5 % | 91,8 % | 0 |

Photos nettes, de biais, en paysage, à reflet, basse définition : 100 %. Floues : 51 % → 92 %. De nuit : 73 % → 96 %, sombres : 99 % (le coin de la feuille resté dans l'ombre est retrouvé par ses bords).
Très floues : 15 % → 34 % (49 % sur les documents d'entretien). Froissées : 97 % → 93 % sur les 192 photos (100 % sur les documents d'entretien), grâce à une seconde lecture des lignes douteuses, redressées et resserrées sur le corps des lettres.

Photos très floues : le moteur mesure la « lisibilité » de la page (part des lignes repérées lues avec assurance).
Sous 0,3 (`photoIllisible`, `src/extraction/ocrCommun.ts`), l'import porte `photoIllisible: true` pour que l'interface propose
de reprendre la photo. Sur les 256 photos du banc : aucune photo nette, sombre, de nuit, froissée ou simplement floue n'est
sous 0,35 ; 15 des 31 photos très floues sont sous 0,3.

Netteté dès la prise de vue : `nettete()` (`src/extraction/pretraitement.ts`) mesure la photo avant toute lecture
(`qualitePhoto` : nette, limite, floue ; côté téléphone `qualiteDeLaPhoto(fichier)` dans `web/src/photo.ts`). Sur 416 photos
(les 256 du banc et 160 de documents jamais vus) : 41 des 45 photos très floues sont dites « floue », aucune autre ne l'est ;
30 des 32 photos floues sont dites « limite », aucune photo nette, sombre ou de nuit.
