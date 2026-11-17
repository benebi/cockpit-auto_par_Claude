import type { MotOcr } from '../core/types.js';
import type { ImageRgba } from '../plateforme/png.js';
import { ETIQUETTE_CLE, fusionnerLectures, pageDepuisResultat, type ModeLecture, type PageOcr, type ResultatTesseract } from './ocrCommun.js';
import { nettoyerLecture, repererPlaques, repererVins } from './reperage.js';
import { demiTour, effacerFilets, tourner, imagePourOcr, qualitePhoto, redresserPhoto, versGris, zoomer, type Gris, type PhotoRedressee, type VersOrigine } from './pretraitement.js';

/** Moteur de reconnaissance propre à la plateforme (tesseract.js sous Node ou dans le navigateur). */
export type Reconnaisseur = (image: Gris, mode: ModeLecture) => Promise<ResultatTesseract>;

/** En dessous, on essaie aussi la page à l'envers : une photo retournée se lit très mal. */
const CONFIANCE_DOUTEUSE = 0.62;

export interface LecturePhoto extends PageOcr {
  /** Corrections appliquées, pour l'explication et les tests. */
  corrections: { feuille: boolean; angle: number; retournee: boolean };
}

/**
 * Lecture optique robuste d'une photo de document prise au téléphone :
 * recadrage et redressement de la feuille, inclinaison, mode paysage, éclairage, puis OCR ;
 * si la lecture est douteuse, la page est aussi lue retournée et la meilleure lecture est gardée.
 * Les cadres des mots sont replacés sur la photo d'origine, pour que les preuves surlignées tombent juste.
 */
/** Lecture d'une page entière par un moteur qui trouve et lit lui-même les lignes (PP-OCR). */
export type LecteurDePage = (g: Gris, options?: { apercu?: number; sansAplanir?: boolean; cote?: number }) => Promise<PageOcr>;

/** En dessous de cette confiance, ou avec si peu de texte, la page est peut-être à l'envers : on essaie l'autre sens. */
const CONFIANCE_PAGE_SURE = 0.8;
/** Sous cette confiance (ou presque sans texte), même après le demi-tour, la page n'a pas été lue. */
const CONFIANCE_PAGE_MANQUEE = 0.3;
/** Lignes repérées (lues ou non) à partir desquelles une page manquée vaut d'être relue couchée. */
const LIGNES_VUES_COUCHEE = 6;
/** Lignes lues pour l'aperçu de la page retournée. */
const LIGNES_APERCU = 6;

/**
 * Lecture par le moteur de page (PP-OCR) : il lit directement la photo redressée, en niveaux de gris, sans aplanir
 * l'éclairage ni effacer les filets (il a appris sur des photos). Seul le sens haut/bas reste à trancher.
 */
async function lireAvecMoteurDePage(photo: ImageRgba, r: PhotoRedressee, lirePage: LecteurDePage): Promise<LecturePhoto> {
  const poids = (p: PageOcr) => p.confiance * Math.sqrt(p.texte.length + 1);
  let page = await lirePage(eclaircir(versGris(r.image)));
  let vers: VersOrigine = r.versOrigine;
  let retournee = false;
  if (page.confiance < CONFIANCE_PAGE_SURE || page.texte.length < 40) {
    const t = demiTour(r.image);
    const envers = eclaircir(versGris(t.image));
    // Aperçu de la page retournée (ses 6 lignes les plus larges, lues une fois) avant de la lire en entier : une photo
    // floue mais à l'endroit ne rend presque rien à l'envers, et sa seconde lecture complète doublait l'attente pour rien.
    // Mesuré sur 200 photos : à l'endroit, l'aperçu retourné pèse au plus 0,53 fois la page ; à l'envers, au moins 2,7 fois.
    if (poids(await lirePage(envers, { apercu: LIGNES_APERCU })) > poids(page) * 0.75) {
      const autre = await lirePage(envers);
      if (poids(autre) > poids(page)) {
        page = autre;
        retournee = true;
        vers = (x, y) => { const p = t.vers(x, y); return r.versOrigine(p.x, p.y); };
      }
    }
  }
  // Presque rien de lu, même retournée : la page est peut-être couchée d'un quart de tour, que l'inclinaison n'a pas vu
  // (photo sombre dans l'habitacle, feuille non détourée). Les deux quarts de tour sont essayés en aperçu, puis lus en
  // entier si l'un d'eux rend nettement plus. Seulement sur une page manquée : une page lue ne paie rien de plus.
  // Une photo sans texte (prise par erreur, habitacle) ne montre presque aucune ligne : elle n'a rien de couché à relire.
  if ((page.confiance < CONFIANCE_PAGE_MANQUEE || page.texte.length < 40) && (page.lignesVues === undefined || page.lignesVues >= LIGNES_VUES_COUCHEE)) {
    for (const deg of [90, -90]) {
      const t = tourner(r.image, deg);
      const couchee = eclaircir(versGris(t.image));
      if (poids(await lirePage(couchee, { apercu: LIGNES_APERCU })) <= Math.max(poids(page), 1) * 1.5) continue;
      const autre = await lirePage(couchee);
      if (poids(autre) > poids(page)) {
        page = autre;
        retournee = true;
        vers = (x, y) => { const p = t.vers(x, y); return r.versOrigine(p.x, p.y); };
        break;
      }
    }
  }
  return {
    texte: nettoyerLecture(page.texte), confiance: confianceSelonLisibilite(page), ...(page.lisibilite !== undefined ? { lisibilite: page.lisibilite } : {}), mots: page.mots.map((m) => replacer(m, vers, photo)), largeur: photo.largeur, hauteur: photo.hauteur,
    corrections: { feuille: !!r.feuille, angle: r.angle, retournee },
  };
}

/**
 * Photo prise dans le noir (papier sous 50 de clarté) : les niveaux du texte et du papier tiennent dans une vingtaine de
 * valeurs, sous le bruit du capteur. Un léger lissage puis un étirement de ces niveaux sur toute l'échelle rendent au
 * moteur une page qu'il sait lire. Une photo plus claire est rendue telle quelle.
 */
export function eclaircir(g: Gris): Gris {
  const compte = new Uint32Array(256);
  for (let i = 0; i < g.px.length; i += 7) compte[g.px[i]!]!++;
  const n = compte.reduce((a, b) => a + b, 0);
  const centile = (q: number) => { let vus = 0; for (let v = 0; v < 256; v++) { vus += compte[v]!; if (vus >= n * q) return v; } return 255; };
  const haut = centile(0.9);
  if (haut >= CLARTE_PAPIER_MIN) return g;
  const bas = centile(0.01), clair = centile(0.995);
  if (clair - bas < 4) return g;
  // Moyenne 3 × 3 calculée sur place : une image intégrale de la photo entière pèserait des dizaines de mégaoctets.
  const { largeur: l, hauteur: h } = g;
  const px = new Uint8Array(g.px.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < l; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(l - 1, x + 1);
      let somme = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) somme += g.px[yy * l + xx]!;
      const moyenne = somme / ((x1 - x0 + 1) * (y1 - y0 + 1));
      px[y * l + x] = Math.max(0, Math.min(255, Math.round(((moyenne - bas) * 255) / (clair - bas))));
    }
  }
  return { largeur: l, hauteur: h, px };
}

/**
 * Une page dont une part des lignes n'a pas pu être lue avec assurance (photo floue) vaut moins que la moyenne de ses
 * lignes lues : les valeurs qu'on en tire sont alors proposées à la vérification plutôt qu'appliquées d'office.
 */
export function confianceSelonLisibilite(page: { confiance: number; lisibilite?: number | undefined }): number {
  return page.lisibilite === undefined ? page.confiance : page.confiance * Math.min(1, page.lisibilite / 0.9);
}

/**
 * Confiance de page au plus égale à ceci quand la photo n'est pas nette (« limite » ou « floue » avant toute lecture) :
 * aucune valeur n'en est alors appliquée d'office (0,6 / 0,95 × 0,97 × 0,95 < 0,6), toutes sont proposées. Sur une photo
 * floue, un chiffre mal lu ne se voit pas dans la confiance moyenne des lignes (« 96420 » lu « 96429 », affirmé).
 * Mesuré : aucune photo nette, sombre ou de nuit n'est dite « limite » (voir scripts/photos-test/README.md).
 */
export const CONFIANCE_PHOTO_PAS_NETTE = 0.6;

/**
 * Clarté du papier : la luminosité que dépassent seulement les 10 % de pixels les plus clairs (0 à 255), sur un pixel sur
 * quatre de chaque sens. Une photo prise dans le noir (sans flash, sous un tableau de bord) reste sous 50 ; une photo de nuit
 * ou dans la pénombre, au-dessus de 60.
 */
export function claretePapier(photo: ImageRgba): number {
  const compte = new Uint32Array(256);
  let n = 0;
  for (let y = 0; y < photo.hauteur; y += 4) {
    for (let x = 0; x < photo.largeur; x += 4) {
      const i = (y * photo.largeur + x) * 4;
      compte[(photo.pixels[i]! * 77 + photo.pixels[i + 1]! * 150 + photo.pixels[i + 2]! * 29) >> 8]!++;
      n++;
    }
  }
  let vus = 0;
  for (let v = 255; v >= 0; v--) { vus += compte[v]!; if (vus >= n * 0.1) return v; }
  return 0;
}

/**
 * Photo trop sombre : même lue avec assurance, un chiffre s'y confond avec un autre (« 11/03/2015 » lu « 11/08/2015 » à 0,92).
 * Comme une photo pas nette, rien n'en est appliqué d'office.
 */
export const CLARTE_PAPIER_MIN = 50;

const plafonnee = (lu: LecturePhoto, n: number | undefined, clarte: number): LecturePhoto =>
  ((n !== undefined && qualitePhoto(n) !== 'nette') || clarte < CLARTE_PAPIER_MIN) && lu.confiance > CONFIANCE_PHOTO_PAS_NETTE ? { ...lu, confiance: CONFIANCE_PHOTO_PAS_NETTE } : lu;

/** `nettete` : netteté de la photo d'origine, mesurée par l'interface avant de la redresser (version téléphone). */
export async function lirePhoto(photo: ImageRgba, reconnaitre: Reconnaisseur, options: { redressee?: boolean; lirePage?: LecteurDePage | null; nettete?: number } = {}): Promise<LecturePhoto> {
  // Photo déjà redressée par l'interface (version téléphone) : on ne refait pas ce travail coûteux, la page est lue telle quelle.
  const r: PhotoRedressee = options.redressee ? { image: photo, versOrigine: (x, y) => ({ x, y }), feuille: null, angle: 0 } : redresserPhoto(photo);
  const n = options.nettete ?? r.nettete;
  return plafonnee(await lireLaPhoto(photo, r, reconnaitre, options.lirePage ?? null), n, claretePapier(photo));
}

async function lireLaPhoto(photo: ImageRgba, r: PhotoRedressee, reconnaitre: Reconnaisseur, lirePage: LecteurDePage | null): Promise<LecturePhoto> {
  if (lirePage) {
    // Le moteur de page peut manquer (appareil trop ancien, mémoire) : la lecture par tesseract ci-dessous prend alors le relais.
    try { return await lireAvecMoteurDePage(photo, r, lirePage); } catch { /* relais */ }
  }
  // Deux lectures de chaque sens essayé : découpage automatique sur la page sans filets (titres, cases),
  // et bloc unique sur la page telle quelle (photo floue). Chacune rattrape ce que l'autre a perdu.
  const lire = async (image: ImageRgba) => {
    const g = imagePourOcr(image);
    const auto = pageDepuisResultat(await reconnaitre(effacerFilets(g), 'auto'));
    const bloc = pageDepuisResultat(await reconnaitre(g, 'bloc'));
    return { auto, bloc, g, score: Math.max(score(auto), score(bloc)) };
  };
  let lu = await lire(r.image);
  let vers: VersOrigine = r.versOrigine;
  let retournee = false;
  if (Math.max(lu.auto.confiance, lu.bloc.confiance) < CONFIANCE_DOUTEUSE) {
    const t = demiTour(r.image);
    const autre = await lire(t.image);
    if (autre.score > lu.score) {
      lu = autre;
      retournee = true;
      vers = (x, y) => { const p = t.vers(x, y); return r.versOrigine(p.x, p.y); };
    }
  }
  const fusion = score(lu.bloc) > score(lu.auto) * 1.3 ? fusionnerLectures(lu.bloc, lu.auto) : fusionnerLectures(lu.auto, lu.bloc);
  const page = await relireLignes(await relireIdentifiants(fusion, lu.g, reconnaitre), lu.g, reconnaitre);
  const mots = page.mots.map((m) => replacer(m, vers, photo));
  return {
    texte: nettoyerLecture(page.texte), confiance: page.confiance, mots, largeur: photo.largeur, hauteur: photo.hauteur,
    corrections: { feuille: !!r.feuille, angle: r.angle, retournee },
  };
}

/** Une lecture vaut par sa confiance et par la quantité de vrais mots lus. */
function score(p: PageOcr): number {
  const mots = (p.texte.match(/\p{L}{3,}/gu) ?? []).length;
  return p.confiance * Math.sqrt(mots + 1);
}

function replacer(m: MotOcr, vers: VersOrigine, photo: ImageRgba): MotOcr {
  const coins = [vers(m.x0, m.y0), vers(m.x1, m.y0), vers(m.x1, m.y1), vers(m.x0, m.y1)];
  const xs = coins.map((c) => c.x), ys = coins.map((c) => c.y);
  const borne = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  return {
    debut: m.debut, fin: m.fin,
    x0: borne(Math.min(...xs), photo.largeur), y0: borne(Math.min(...ys), photo.hauteur),
    x1: borne(Math.max(...xs), photo.largeur), y1: borne(Math.max(...ys), photo.hauteur),
    ...(m.score !== undefined ? { score: Math.round(m.score * 1000) / 1000 } : {}),
    ...(m.doutes ? { doutes: m.doutes } : {}),
  };
}

const ETIQUETTE_PLAQUE = /(?:immat\w*|plaque)\s*[.:]?\s*(?:du v[ée]hicule)?\s*:?/i;
const ETIQUETTE_VIN = /(?:\bvin\b|identification|s[ée]rie|ch[aâ]ssis|^\s*E\s*[.:])\s*[.:]?\s*:?/i;
/** Au plus ce nombre de relectures par page : chacune coûte une petite lecture. */
const RELECTURES_MAX = 4;

interface Zone { mode: 'plaque' | 'vin'; x0: number; y0: number; x1: number; y1: number }

/**
 * Relecture ciblée des identifiants : la plaque et le VIN, là où la page les montre (après leur étiquette,
 * ou là où un candidat a été lu), sont relus agrandis, ligne seule, avec leur seul alphabet. Une relecture
 * propre est ajoutée à la page sous son étiquette ; le repérage la préfère à une lecture qu'il a dû corriger.
 */
async function relireIdentifiants(page: PageOcr, g: Gris, reconnaitre: Reconnaisseur): Promise<PageOcr> {
  const { texte, mots } = page;
  const zones: Zone[] = [];
  const zoneDe = (debut: number, fin: number, mode: Zone['mode']): Zone | null => {
    const m = mots.filter((x) => x.fin > debut && x.debut < fin);
    if (!m.length) return null;
    return { mode, x0: Math.min(...m.map((x) => x.x0)), y0: Math.min(...m.map((x) => x.y0)), x1: Math.max(...m.map((x) => x.x1)), y1: Math.max(...m.map((x) => x.y1)) };
  };
  const ajouter = (z: Zone | null) => {
    if (!z || zones.some((y) => y.mode === z.mode && y.x0 < z.x1 && z.x0 < y.x1 && y.y0 < z.y1 && z.y0 < y.y1)) return;
    zones.push(z);
  };
  for (const c of repererPlaques([texte])) if (c.format === 'siv') ajouter(zoneDe(c.debut, c.fin, 'plaque'));
  for (const c of repererVins([texte])) ajouter(zoneDe(c.debut, c.fin, 'vin'));
  // Étiquette sans valeur lisible derrière : on relit les quelques mots qui la suivent.
  let debutLigne = 0;
  for (const ligne of texte.split('\n')) {
    for (const [mode, motif, nbMots] of [['plaque', ETIQUETTE_PLAQUE, 3], ['vin', ETIQUETTE_VIN, 2]] as const) {
      const m = motif.exec(ligne);
      if (!m) continue;
      const apres = debutLigne + m.index + m[0].length;
      const suivants = mots.filter((x) => x.debut >= apres && x.fin <= debutLigne + ligne.length).slice(0, nbMots);
      if (suivants.length) ajouter(zoneDe(suivants[0]!.debut, suivants[suivants.length - 1]!.fin, mode));
    }
    debutLigne += ligne.length + 1;
  }
  let resultat = page;
  for (const z of zones.slice(0, RELECTURES_MAX)) {
    const h = z.y1 - z.y0;
    if (h < 6 || z.x1 - z.x0 < h) continue;
    const marge = h * 0.45;
    const facteur = Math.max(1, Math.min(4, 56 / h));
    const image = zoomer(g, z.x0 - marge, z.y0 - marge, z.x1 + marge, z.y1 + marge, facteur);
    const lu = (await reconnaitre(image, z.mode)).text.replace(/\s+/g, ' ').trim();
    const valeur = z.mode === 'plaque' ? plaquePropre(lu) : vinPropre(lu);
    if (!valeur) continue;
    const ligne = `${z.mode === 'plaque' ? 'Immatriculation' : 'VIN'} : ${valeur}`;
    const debut = resultat.texte.replace(/\s+$/, '').length + 1 + ligne.length - valeur.length;
    resultat = {
      ...resultat,
      texte: `${resultat.texte.replace(/\s+$/, '')}\n${ligne}\n`,
      mots: [...resultat.mots, { debut, fin: debut + valeur.length, x0: Math.round(z.x0), y0: Math.round(z.y0), x1: Math.round(z.x1), y1: Math.round(z.y1) }],
    };
  }
  return resultat;
}

/** Au plus ce nombre de lignes relues par page. */
const LIGNES_RELUES_MAX = 6;
/** Libellés qui doivent être suivis d'une valeur ; s'ils n'en ont pas, la ligne est relue seule sur toute la largeur de la page. */
const LIGNE_A_VALEUR: [RegExp, RegExp][] = [
  [/total\s*t\.?t\.?c|net\s+[àa]\s+payer|montant\s+t\.?t\.?c|(?:total|montant)\s+h\.?\s?t|^\W*t\.?v\.?a\b/i, /\d[.,]\d{2}(?!\s*%)/],
  [/kilom[ée]trage|\bkms?\b\s*(?:compteur|relev[ée]|au compteur)?\s*:|\bcompteur\b/i, /\d{3}/],
  [/\bdate\s+(?:de\s+(?:la\s+)?factur\w*|du\s+contr[ôo]le)|limite\s+de\s+validit|prochain\s+contr[ôo]le\s+[àa]\s+effectuer|contre[- ]visite\s+(?:[àa]\s+effectuer\s+)?avant/i, /\d{1,2}[/.-]\d{1,2}[/.-]\d{2}/],
];

/**
 * Relecture des lignes à libellé sans valeur : sur une facture en tableau, le découpage de la page lit souvent les libellés
 * (« Total TTC ») et la colonne des montants séparément, ou perd celle-ci. La bande de la page à la hauteur du libellé
 * est relue agrandie comme une seule ligne ; si la valeur attendue y apparaît, la ligne est ajoutée au texte.
 */
async function relireLignes(page: PageOcr, g: Gris, reconnaitre: Reconnaisseur): Promise<PageOcr> {
  let resultat = page;
  let relues = 0;
  let debutLigne = 0;
  const sansAccent = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const ligne of page.texte.split('\n')) {
    const debut = debutLigne;
    debutLigne += ligne.length + 1;
    if (relues >= LIGNES_RELUES_MAX || ligne.length > 60) continue;
    const regle = LIGNE_A_VALEUR.find(([libelle]) => libelle.test(ligne));
    if (!regle) continue;
    const m = regle[0].exec(ligne)!;
    if (regle[1].test(ligne.slice(m.index + m[0].length))) continue;
    // La même valeur est peut-être lisible sur une autre ligne du même libellé (lecture « bloc » fusionnée) : inutile de relire.
    const cle = sansAccent(m[0]).replace(/\W+/g, ' ').trim();
    if (resultat.texte.split('\n').some((l) => l !== ligne && sansAccent(l).replace(/\W+/g, ' ').includes(cle) && regle[1].test(l.slice(Math.max(0, sansAccent(l).search(ETIQUETTE_CLE)))))) continue;
    const mots = page.mots.filter((x) => x.debut >= debut && x.fin <= debut + ligne.length);
    if (!mots.length) continue;
    const y0 = Math.min(...mots.map((x) => x.y0)), y1 = Math.max(...mots.map((x) => x.y1)), x0 = Math.min(...mots.map((x) => x.x0));
    const h = y1 - y0;
    if (h < 6 || h > g.hauteur / 8) continue;
    relues++;
    const marge = h * 0.4;
    const image = zoomer(g, x0 - marge, y0 - marge, g.largeur, y1 + marge, Math.max(1, Math.min(3, 48 / h)));
    const lu = (await reconnaitre(image, 'ligne')).text.replace(/\s+/g, ' ').trim();
    const lm = regle[0].exec(lu);
    if (!lm || !regle[1].test(lu.slice(lm.index + lm[0].length))) continue;
    const base = resultat.texte.replace(/\s+$/, '');
    resultat = {
      ...resultat,
      texte: `${base}\n${lu}\n`,
      mots: [...resultat.mots, { debut: base.length + 1, fin: base.length + 1 + lu.length, x0: Math.round(x0), y0: Math.round(y0), x1: g.largeur, y1: Math.round(y1) }],
    };
  }
  return resultat;
}

/** Plaque relue sans aucune correction, sinon rien : une relecture douteuse n'apporte rien. */
function plaquePropre(lu: string): string | null {
  const c = repererPlaques([lu.toUpperCase()]).find((x) => x.format === 'siv' && x.corrections === 0);
  return c?.valeur ?? null;
}

function vinPropre(lu: string): string | null {
  const compact = lu.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(compact) || !/\d{4}$/.test(compact)) return null;
  // Le premier caractère désigne la région du constructeur : Europe, Asie, Amérique (pas l'Afrique, rare ici).
  // Un VIN « relu » qui commence autrement est une autre ligne de la carte grise (F.1, G…), pas un VIN.
  if (!/^[J-NPR-Z1-9]/.test(compact) || (compact.match(/[A-Z]/g) ?? []).length < 3) return null;
  return compact;
}
