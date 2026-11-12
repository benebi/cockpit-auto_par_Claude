import type { MotOcr } from '../core/types.js';
import type { ImageRgba } from '../plateforme/png.js';
import { fusionnerLectures, pageDepuisResultat, type ModeLecture, type PageOcr, type ResultatTesseract } from './ocrCommun.js';
import { nettoyerLecture } from './reperage.js';
import { demiTour, effacerFilets, imagePourOcr, redresserPhoto, type Gris, type PhotoRedressee, type VersOrigine } from './pretraitement.js';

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
export async function lirePhoto(photo: ImageRgba, reconnaitre: Reconnaisseur, options: { redressee?: boolean } = {}): Promise<LecturePhoto> {
  // Photo déjà redressée par l'interface (version téléphone) : on ne refait pas ce travail coûteux, la page est lue telle quelle.
  const r: PhotoRedressee = options.redressee ? { image: photo, versOrigine: (x, y) => ({ x, y }), feuille: null, angle: 0 } : redresserPhoto(photo);
  // Deux lectures de chaque sens essayé : découpage automatique sur la page sans filets (titres, cases),
  // et bloc unique sur la page telle quelle (photo floue). Chacune rattrape ce que l'autre a perdu.
  const lire = async (image: ImageRgba) => {
    const g = imagePourOcr(image);
    const auto = pageDepuisResultat(await reconnaitre(effacerFilets(g), 'auto'));
    const bloc = pageDepuisResultat(await reconnaitre(g, 'bloc'));
    return { auto, bloc, score: Math.max(score(auto), score(bloc)) };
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
  const page = score(lu.bloc) > score(lu.auto) * 1.3 ? fusionnerLectures(lu.bloc, lu.auto) : fusionnerLectures(lu.auto, lu.bloc);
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
  };
}
