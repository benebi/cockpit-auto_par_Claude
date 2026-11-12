# Photos de test réalistes

Documents fictifs (avis de contravention, carte grise, facture, contrôle technique, attestation d'assurance, facture à ancienne plaque)
rendus en HTML puis « photographiés » : perspective, rotation, table en fond, ombre, flou, bruit, JPEG, mode paysage.

```sh
NODE_PATH=$(npm root -g) node scripts/photos-test/rendre.mjs /tmp/propres   # Playwright
python3 scripts/photos-test/degrader.py /tmp/propres /tmp/photos            # Pillow + numpy
```

Une sélection est gardée dans `tests/fixtures/photos/` et lue par `tests/photos.test.ts` (OCR local complet).
Sur les 30 photos générées : type reconnu 30/30, plaque juste 27/30, VIN 5/5 (avant ce travail : plaque 6/30).
