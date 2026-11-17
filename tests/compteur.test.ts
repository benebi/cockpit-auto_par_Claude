import { describe, expect, it } from 'vitest';
import { fantomeDe, interpreterCompteur, lireCompteurImage, SEUIL_COMPTEUR } from '../src/extraction/compteur.js';
import type { PageOcr } from '../src/extraction/ocrCommun.js';

/** Page lue à partir de morceaux posés sur l'image : [texte, x, y, largeur, score?]. Hauteur de ligne 40 px. */
function page(morceaux: [string, number, number, number, number?][]): PageOcr {
  let texte = '';
  const mots = morceaux.map(([t, x, y, l, score]) => {
    const debut = texte.length;
    texte += `${t}\n`;
    return { debut, fin: debut + t.length, x0: x, y0: y, x1: x + l, y1: y + 40, score: score ?? 0.98 };
  });
  return { texte, mots, confiance: 0.97, largeur: 1600, hauteur: 900 };
}

describe('relevé du compteur : le total, jamais autre chose', () => {
  it('« ODO 123456 km » est affirmé ; le journalier, l’autonomie, l’heure et la température ne sont pas candidats', () => {
    const r = interpreterCompteur(page([['14:32', 700, 100, 120], ['12°C', 850, 100, 80], ['⛽ 420 km', 670, 200, 200], ['TRIP A', 670, 300, 120], ['456.7 km', 800, 300, 130], ['ODO', 670, 400, 80], ['123456 km', 800, 400, 150]]));
    expect(r.km).toBe(123456);
    expect(r.confiance).toBeGreaterThanOrEqual(SEUIL_COMPTEUR);
    expect(r.candidats).not.toContain(420);
    expect(r.candidats).not.toContain(456);
  });

  it('seul le journalier est visible : rien n’est rendu, et la raison le dit', () => {
    const r = interpreterCompteur(page([['TRIP B', 540, 550, 120], ['3456.7', 700, 550, 140], ['120', 300, 300, 60], ['140', 400, 250, 60]]));
    expect(r.km).toBeNull();
    expect(r.raison).toBe('journalier_seul');
    expect(r.candidats).toEqual([]);
  });

  it('les graduations du cadran (« 100 120 ») ne font pas un kilométrage', () => {
    const r = interpreterCompteur(page([['100 120', 300, 200, 160], ['20', 100, 500, 40], ['240', 600, 500, 60], ['km/h', 350, 600, 80]]));
    expect(r.km).toBeNull();
    expect(r.candidats).not.toContain(100120);
  });

  it('« Service dans 8 500 km » et « 6,2 l/100 km » ne sont pas le compteur', () => {
    const r = interpreterCompteur(page([['Autonomie', 80, 300, 160], ['612 km', 80, 350, 120], ['Kilométrage total', 820, 300, 260], ['45 210 km', 820, 350, 180], ['Service dans 8 500 km', 820, 550, 360], ['6,2 l/100 km', 80, 780, 200]]));
    expect(r.km).toBe(45210);
    expect(r.candidats).not.toContain(8500);
    expect(r.candidats).not.toContain(612);
  });

  it('un compteur en miles est rendu avec son unité, jamais converti ni pris pour des kilomètres', () => {
    const r = interpreterCompteur(page([['MPH', 400, 600, 80], ['ODO 56,789 mi', 910, 450, 300]]));
    expect(r.unite).toBe('mi');
    expect(r.km).toBe(56789);
  });

  it('deux totaux possibles sans « ODO » : proposés tous deux, aucun affirmé', () => {
    const r = interpreterCompteur(page([['84512', 200, 400, 140], ['91230', 900, 400, 140]]));
    expect(r.km).toBeNull();
    expect(r.raison).toBe('ambigu');
    expect(r.candidats).toEqual(expect.arrayContaining([84512, 91230]));
  });

  it('une lecture incertaine du moteur, ou des lettres lues pour des chiffres, reste proposée', () => {
    expect(interpreterCompteur(page([['ODO', 100, 100, 80], ['123456 km', 200, 100, 150, 0.5]])).km).toBeNull();
    const r = interpreterCompteur(page([['ODO', 100, 100, 80], ['12O456 km', 200, 100, 150]]));
    expect(r.km).toBeNull();
    expect(r.candidats[0]).toBe(120456);
  });

  it('un total de trois chiffres seulement (« ODO 300 km », chiffres de tête perdus) n’est que proposé', () => {
    const r = interpreterCompteur(page([['ODO', 100, 100, 80], ['300 km', 200, 100, 120]]));
    expect(r.km).toBeNull();
    expect(r.candidats[0]).toBe(300);
  });

  it('un compteur qui recule par rapport au dernier relevé n’est que proposé', () => {
    const p = page([['ODO', 100, 100, 80], ['98000 km', 200, 100, 150]]);
    expect(interpreterCompteur(p).km).toBe(98000);
    expect(interpreterCompteur(p, { precedent: 99500 }).km).toBeNull();
  });

  it('un bond invraisemblable depuis le dernier relevé (dixième du rouleau compté) n’est que proposé, la valeur vraisemblable en tête', () => {
    const avecUnite = page([['578314 km', 500, 640, 400]]);
    expect(interpreterCompteur(avecUnite).km).toBe(578314);
    expect(interpreterCompteur(avecUnite, { precedent: 57000 }).km).toBeNull();
    const nu = interpreterCompteur(page([['578314', 500, 640, 400]]), { precedent: 57000 });
    expect(nu.km).toBeNull();
    expect(nu.candidats[0]).toBe(57831);
  });

  it('chiffre de tête peut-être sauté : lettre collée devant (« oDd73033 »), ou morceau lu sans assurance', () => {
    expect(interpreterCompteur(page([['oDd73033 km', 700, 500, 240]])).km).toBeNull();
    expect(interpreterCompteur(page([['23276 km', 700, 500, 220, 0.72]])).km).toBeNull();
    // Libellé collé, cinq chiffres : décollé et proposé, jamais affirmé (« oD73033 » peut être « ODO 173033 »).
    const colle = interpreterCompteur(page([['oD73033 km', 700, 500, 240, 0.97]]));
    expect(colle.km).toBeNull();
    expect(colle.candidats[0]).toBe(73033);
    // Six chiffres : un chiffre de tête avalé ferait plus d'un million de kilomètres, la valeur est affirmée.
    expect(interpreterCompteur(page([['oD173033 km', 700, 500, 240, 0.97]])).km).toBe(173033);
    // Cinq chiffres, mais le relevé précédent écarte toute valeur à un chiffre de plus : affirmée.
    expect(interpreterCompteur(page([['oD39043 km', 700, 500, 240, 0.97]]), { precedent: 36000 }).km).toBe(39043);
    // Cinq chiffres, relevé précédent à 170 000 : « 173033 » est vraisemblable, rien n'est affirmé.
    expect(interpreterCompteur(page([['oD73033 km', 700, 500, 240, 0.97]]), { precedent: 170000 }).km).toBeNull();
    expect(interpreterCompteur(page([['ODO 173033 km', 700, 500, 260, 0.97]])).km).toBe(173033);
  });

  it('« 95 km » seul (pictogramme de la pompe non lu) n’est que proposé ; il ne fait pas douter d’un total de six chiffres', () => {
    expect(interpreterCompteur(page([['95 km', 700, 300, 110]])).km).toBeNull();
    expect(interpreterCompteur(page([['95 km', 700, 300, 110], ['173033 km', 700, 500, 200]])).km).toBe(173033);
  });

  it('rouleaux espacés (« 3 23065 » suivi de « km ») rassemblés ; un rouleau nu propose aussi la valeur sans le dixième', () => {
    expect(interpreterCompteur(page([['3 23065', 650, 700, 360], ['km', 1015, 700, 50]])).km).toBe(323065);
    const r = interpreterCompteur(page([['852472', 500, 640, 400]]));
    expect(r.km).toBeNull();
    expect(r.candidats.slice(0, 2)).toEqual([852472, 85247]);
  });

  it('rien d’inventé : journalier à l’écran et nombre nu (décimale perdue), ou chiffres trop faibles', () => {
    const trip = interpreterCompteur(page([['TRIP B', 540, 550, 120], ['1001', 700, 550, 100], ['120', 300, 300, 60]]));
    expect(trip.raison).toBe('journalier_seul');
    expect(trip.candidats).toEqual([]);
    const faible = interpreterCompteur(page([['101', 500, 400, 70], ['1', 900, 400, 20]]));
    expect(faible.candidats).toEqual([]);
    expect(faible.km).toBeNull();
    // Un total suivi de son unité reste lu même avec le journalier à côté.
    expect(interpreterCompteur(page([['TRIP A', 540, 450, 120], ['456.7 km', 700, 450, 130], ['123456 km', 700, 550, 150]])).km).toBe(123456);
  });
});


describe('afficheur à matrice de points : « ODO » lu en zéros', () => {
  it('« 000 144363 » est le total désigné ; « 000 1443 » n’est que proposé (chiffres de tête pris pour des zéros)', () => {
    expect(interpreterCompteur(page([['TRIP 637.7', 100, 100, 300], ['km', 900, 100, 60], ['000 144363', 100, 300, 400]])).km).toBe(144363);
    const ampute = interpreterCompteur(page([['TRIP 637', 100, 100, 300], ['000 1443 km', 100, 300, 400]]));
    expect(ampute.km).toBeNull();
  });

  it('« 00035389 » collé : le libellé est décollé, la valeur proposée (un chiffre de tête a pu être avalé)', () => {
    const r = interpreterCompteur(page([['TRIP1906.8', 100, 100, 300], ['00035389', 100, 300, 300], ['km', 500, 300, 60]]));
    expect(r.km).toBeNull();
    expect(r.candidats[0]).toBe(35389);
  });
});

describe('afficheur à segments : les segments éteints ne font pas un faux kilométrage', () => {
  it('reconnaît une lecture qui n’ajoute que des segments éteints', () => {
    expect(fantomeDe(832988, 132941)).toBe(true);
    expect(fantomeDe(832988, 133941)).toBe(false); // un 2 n'est pas un 3 avec des segments en plus
    expect(fantomeDe(888941, 132941)).toBe(true);
    expect(fantomeDe(289845, 279045)).toBe(true);
    expect(fantomeDe(135389, 35389)).toBe(true);
    expect(fantomeDe(80150, 80858)).toBe(false);
    expect(fantomeDe(80858, 80150)).toBe(true);
    expect(fantomeDe(279045, 279045)).toBe(false);
    expect(fantomeDe(1443, 144363)).toBe(false);
  });

  it('une valeur sûre relue autrement en deux tons n’est plus que proposée, la relecture sans fantômes d’abord', async () => {
    const photo = { largeur: 400, hauteur: 200, pixels: new Uint8Array(400 * 200 * 4) };
    for (let i = 0; i < photo.pixels.length; i += 4) { const v = ((i / 4) % 7) * 36; photo.pixels.set([v, v, v, 255], i); }
    const lues = [page([['ODO', 100, 400, 80], ['289845 km', 200, 400, 150]]), page([['ODO', 100, 400, 80], ['279045 km', 200, 400, 150]])];
    let n = 0;
    const r = await lireCompteurImage(photo, async () => lues[Math.min(n++, 1)]!);
    expect(r.km).toBeNull();
    expect(r.candidats.slice(0, 2)).toEqual([279045, 289845]);
  });

  it('voiture neuve : « ODO 888 » sur un afficheur aux segments éteints, la relecture en deux tons propose 272 en premier, jamais affirmé', async () => {
    const photo = { largeur: 400, hauteur: 200, pixels: new Uint8Array(400 * 200 * 4) };
    for (let i = 0; i < photo.pixels.length; i += 4) { const v = ((i / 4) % 7) * 36; photo.pixels.set([v, v, v, 255], i); }
    const huit = page([['ODO', 100, 400, 80], ['888', 300, 400, 120], ['km', 450, 400, 40]]);
    const lues = [huit, huit, page([['TRIP 12.4', 100, 300, 200], ['272', 300, 400, 120]])];
    let n = 0;
    const r = await lireCompteurImage(photo, async () => lues[Math.min(n++, 2)]!);
    expect(r.km).toBeNull();
    expect(r.candidats[0]).toBe(272);
    expect(r.candidats).not.toContain(888);
  });

  it('rien de relu : une valeur à trois « 8 », ou un écran plein de « 8 » ailleurs, n’est que proposée', async () => {
    const photo = { largeur: 400, hauteur: 200, pixels: new Uint8Array(400 * 200 * 4) };
    for (let i = 0; i < photo.pixels.length; i += 4) { const v = ((i / 4) % 7) * 36; photo.pixels.set([v, v, v, 255], i); }
    const vide = page([]);
    let n = 0;
    const a = await lireCompteurImage(photo, async () => (n++ === 0 ? page([['ODO', 100, 400, 80], ['188845 km', 200, 400, 150]]) : vide));
    expect(a.km).toBeNull();
    expect(a.candidats[0]).toBe(188845);
    n = 0;
    const b = await lireCompteurImage(photo, async () => (n++ === 0 ? page([['TRIP 8888 8808', 100, 300, 300], ['ODO', 100, 400, 80], ['290845 km', 200, 400, 150]]) : vide));
    expect(b.km).toBeNull();
    n = 0;
    const c = await lireCompteurImage(photo, async () => (n++ === 0 ? page([['TRIP 193.1', 100, 300, 300], ['ODO', 100, 400, 80], ['290845 km', 200, 400, 150]]) : vide));
    expect(c.km).toBe(290845);
    // Relue pareil, « 888888 » reste suspecte : de loin, les deux lectures voient les segments éteints.
    const d = await lireCompteurImage(photo, async () => page([['ODO', 100, 400, 80], ['888888 km', 200, 400, 150]]));
    expect(d.km).toBeNull();
  });

  it('relue à l’identique, la valeur reste affirmée', async () => {
    const photo = { largeur: 400, hauteur: 200, pixels: new Uint8Array(400 * 200 * 4) };
    for (let i = 0; i < photo.pixels.length; i += 4) { const v = ((i / 4) % 7) * 36; photo.pixels.set([v, v, v, 255], i); }
    const r = await lireCompteurImage(photo, async () => page([['ODO', 100, 400, 80], ['279045 km', 200, 400, 150]]));
    expect(r.km).toBe(279045);
  });
});

describe('tableaux de bord variés (corpus compteurs-varies, 17/11)', () => {
  it('menu « Véhicule » : le libellé loin à gauche sur la même rangée désigne la valeur ; « Depuis le départ » est le journalier', () => {
    const r = interpreterCompteur(page([['Kilométrage total', 140, 260, 360], ['30 509 km', 1260, 260, 200], ['Depuis le départ', 140, 380, 340], ['233 km', 1320, 380, 140],
      ['Prochain entretien', 140, 500, 380], ['12 900 km / 171 j', 1100, 500, 360], ['Consommation moyenne', 140, 620, 460], ['7.9 l/100 km', 1200, 620, 260]]));
    expect(r.km).toBe(30509);
    expect(r.confiance).toBeGreaterThanOrEqual(SEUIL_COMPTEUR);
    expect(r.candidats).not.toContain(12900);
    expect(r.candidats).not.toContain(233);
  });

  it('menu photographié très penché : deux libellés possibles pour la rangée, rien n’est affirmé (ni l’entretien, ni le total)', () => {
    // Cadres relevés sur la photo (var-menu-vehicule-2--nuit) : [texte, x0, y0, x1, y1].
    const cadres: [string, number, number, number, number][] = [['Kilométrage total', 183, 255, 530, 348], ['193 634 km', 1166, 314, 1417, 394], ['Depuis le départ', 182, 360, 519, 450],
      ['780 km', 1246, 426, 1409, 494], ['Prochain entretien', 177, 460, 549, 553], ['13 900 km / 139 j', 1050, 512, 1410, 608], ['Consommation moyenne', 168, 558, 675, 672], ['7.5 l/100 km', 1140, 625, 1400, 704]];
    let texte = '';
    const mots = cadres.map(([t, x0, y0, x1, y1]) => { const debut = texte.length; texte += `${t}\n`; return { debut, fin: debut + t.length, x0, y0, x1, y1, score: 0.98 }; });
    const r = interpreterCompteur({ texte, mots, confiance: 0.97, largeur: 1600, hauteur: 900 });
    expect(r.km).toBeNull();
  });

  it('le libellé juste au-dessus l’emporte sur un libellé lointain de la même rangée (« Range » à gauche, « Odometer » dessus)', () => {
    const r = interpreterCompteur(page([['Odometer', 832, 150, 190], ['Range', 154, 196, 120], ['56 307 km', 832, 196, 300], ['244 km', 151, 240, 210]]));
    expect(r.km).toBe(56307);
  });

  it('rouleaux « 16 609 » puis la plaque « MILES » : un chiffre doublé a pu se perdre, la valeur n’est que proposée', () => {
    const r = interpreterCompteur(page([['16 609', 397, 300, 600], ['MILES', 1072, 300, 190]]));
    expect(r.km).toBeNull();
    expect(r.candidats).toContain(16609);
    // Écrit avec son unité, ou six chiffres sur les rouleaux : sûr.
    expect(interpreterCompteur(page([['16 609 mi', 397, 300, 600]])).km).toBe(16609);
    expect(interpreterCompteur(page([['166609', 397, 300, 600], ['MILES', 1072, 300, 190]])).km).toBe(166609);
  });

  it('« Gesamt » désigne le total ; « Reichweite » est l’autonomie', () => {
    const r = interpreterCompteur(page([['Reichweite', 310, 230, 200], ['952 km', 1000, 230, 190], ['Gesamt', 310, 500, 150], ['195.783 km', 950, 500, 290]]));
    expect(r.km).toBe(195783);
    expect(r.candidats).not.toContain(952);
  });
});
