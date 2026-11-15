// Fabrique les deux PDF des parcours téléphone : un PDF de texte (facture) et un PDF scanné (une photo par page,
// avec pour seul texte le filigrane de l'appli de scan). Usage : node scripts/photos-test/rendre-pdf.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const fixtures = path.resolve(import.meta.dirname, '../../tests/fixtures');
const echapper = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
mkdirSync(path.join(fixtures, 'pdf'), { recursive: true });

const nav = await chromium.launch();
const page = await nav.newPage();
const texte = readFileSync(path.join(fixtures, 'facture-vidange.txt'), 'utf8');
await page.setContent(`<pre style="font: 12pt Helvetica, Arial, sans-serif; margin: 2cm">${echapper(texte)}</pre>`);
writeFileSync(path.join(fixtures, 'pdf', 'facture-vidange.pdf'), await page.pdf({ format: 'A4' }));

const photo = readFileSync(path.join(fixtures, 'photos', 'controle-technique--net.jpg')).toString('base64');
await page.setContent(`<body style="margin:0"><img src="data:image/jpeg;base64,${photo}" style="width:100%"><p style="position:absolute;bottom:4mm;right:8mm;font:7pt sans-serif;color:#888">Scanné avec ScanFacile</p></body>`);
writeFileSync(path.join(fixtures, 'pdf', 'controle-technique-scan.pdf'), await page.pdf({ format: 'A4', printBackground: true }));
await nav.close();
