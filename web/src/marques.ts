/**
 * Marques et modèles courants sur les routes françaises, pour décrire sa voiture sans taper :
 * de simples propositions, classées par diffusion ; toute autre marque ou tout autre modèle s'écrit librement.
 */
export const MARQUES: Record<string, string[]> = {
  Renault: ['Clio', 'Captur', 'Mégane', 'Twingo', 'Zoe', 'Scénic', 'Kadjar', 'Arkana', 'Austral', 'Kangoo', 'Espace', 'Laguna', 'Modus', 'Koleos', 'Talisman', 'Trafic', 'Master', 'Symbioz', 'R5', 'Mégane E-Tech', 'Scénic E-Tech', 'Grand Scénic', 'Rafale', 'R4', 'Fluence', 'Twizy', 'Express'],
  Peugeot: ['208', '2008', '308', '3008', '5008', '207', '206', '108', '107', '508', '307', '407', 'Partner', 'Rifter', '408', 'Expert', 'Boxer', '106', '1007', '301', '807', '4008', 'RCZ', 'Traveller', 'Bipper', 'iOn'],
  Citroën: ['C3', 'C3 Aircross', 'C4', 'C5 Aircross', 'C1', 'Berlingo', 'C4 Picasso', 'C3 Picasso', 'C4 Cactus', 'C5', 'C2', 'Xsara Picasso', 'Saxo', 'Ami', 'C5 X', 'Jumpy', 'Jumper', 'DS3', 'Grand C4 Picasso', 'C4 X', 'C4 Aircross', 'Xsara', 'C-Elysée', 'C8', 'Nemo', 'SpaceTourer', 'C-Zero', 'DS4', 'DS5'],
  Dacia: ['Sandero', 'Duster', 'Logan', 'Jogger', 'Spring', 'Lodgy', 'Dokker', 'Bigster'],
  Volkswagen: ['Golf', 'Polo', 'Tiguan', 'T-Roc', 'T-Cross', 'Passat', 'Touran', 'Up!', 'ID.3', 'ID.4', 'Taigo', 'Caddy', 'Touareg', 'Coccinelle', 'Transporter', 'ID.5', 'ID.7', 'ID. Buzz', 'Arteon', 'Scirocco', 'Sharan', 'Fox', 'e-Up!'],
  Toyota: ['Yaris', 'Yaris Cross', 'C-HR', 'Corolla', 'Aygo', 'Aygo X', 'RAV4', 'Auris', 'Prius', 'Verso', 'Hilux', 'Proace', 'bZ4X', 'Land Cruiser', 'Avensis', 'iQ', 'Proace City'],
  Ford: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'C-Max', 'Ka', 'EcoSport', 'Mondeo', 'S-Max', 'Transit', 'Ranger', 'Mustang Mach-E', 'Explorer', 'B-Max', 'Galaxy', 'Tourneo', 'Transit Connect'],
  Opel: ['Corsa', 'Astra', 'Mokka', 'Crossland', 'Grandland', 'Meriva', 'Zafira', 'Adam', 'Insignia', 'Agila', 'Vivaro', 'Combo', 'Karl', 'Frontera', 'Tigra'],
  Fiat: ['500', 'Panda', 'Tipo', '500X', 'Punto', '600', '500L', 'Doblo', 'Ducato', 'Bravo', '500e', 'Grande Panda', 'Grande Punto', 'Fiorino', 'Topolino'],
  BMW: ['Série 1', 'Série 3', 'X1', 'Série 2', 'X3', 'Série 5', 'X2', 'X5', 'Série 4', 'i3', 'iX1', 'i4', 'X6', 'X4', 'iX3', 'iX', 'i5', 'Z4'],
  Mercedes: ['Classe A', 'Classe C', 'GLA', 'Classe B', 'GLC', 'Classe E', 'CLA', 'GLB', 'Vito', 'Sprinter', 'Citan', 'EQA', 'Classe V', 'EQB', 'EQC', 'EQE', 'GLE', 'Classe S'],
  Audi: ['A3', 'A1', 'Q3', 'A4', 'Q2', 'Q5', 'A5', 'A6', 'TT', 'Q7', 'Q4 e-tron', 'A2', 'Q8', 'e-tron', 'Q6 e-tron', 'A7'],
  Nissan: ['Qashqai', 'Juke', 'Micra', 'X-Trail', 'Leaf', 'Note', 'Navara', 'Townstar', 'Ariya', 'Pixo', 'NV200', 'Pulsar'],
  Hyundai: ['Tucson', 'i20', 'Kona', 'i10', 'i30', 'Bayon', 'ix35', 'Santa Fe', 'Ioniq', 'Ioniq 5', 'ix20', 'Ioniq 6', 'Inster', 'Getz'],
  Kia: ['Sportage', 'Picanto', 'Niro', 'Ceed', 'Stonic', 'Rio', 'XCeed', 'Sorento', 'EV6', 'EV3', 'Venga', 'Soul', 'e-Niro', 'EV9', 'Carens'],
  Seat: ['Ibiza', 'Leon', 'Arona', 'Ateca', 'Mii', 'Tarraco', 'Altea', 'Alhambra'],
  Skoda: ['Fabia', 'Octavia', 'Kamiq', 'Karoq', 'Kodiaq', 'Scala', 'Superb', 'Citigo', 'Enyaq', 'Yeti', 'Rapid'],
  Suzuki: ['Swift', 'Vitara', 'Ignis', 'S-Cross', 'Jimny', 'Alto', 'Celerio', 'Splash', 'SX4'],
  Mini: ['Mini', 'Countryman', 'Clubman', 'Cabrio', 'Paceman', 'Aceman'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  DS: ['DS 3', 'DS 7', 'DS 4', 'DS 3 Crossback', 'DS 5', 'DS 9'],
  MG: ['MG4', 'ZS', 'HS', 'MG3', 'MG5', 'Marvel R', 'EHS', 'MG S5', 'Cyberster'],
  Volvo: ['XC40', 'XC60', 'V40', 'XC90', 'V60', 'EX30', 'S60', 'V90', 'C30', 'EX40', 'EX90', 'V50', 'V70'],
  Mazda: ['CX-5', 'Mazda2', 'Mazda3', 'CX-30', 'CX-3', 'MX-5', 'Mazda6', 'CX-60'],
  Honda: ['Jazz', 'Civic', 'HR-V', 'CR-V', 'e', 'ZR-V', 'Accord'],
  Jeep: ['Avenger', 'Renegade', 'Compass', 'Wrangler', 'Grand Cherokee', 'Cherokee'],
  Cupra: ['Formentor', 'Born', 'Leon', 'Ateca', 'Terramar', 'Tavascan', 'Raval'],
  Smart: ['Fortwo', 'Forfour', '#1', '#3'],
  'Alfa Romeo': ['Giulietta', 'MiTo', 'Tonale', 'Stelvio', 'Giulia', 'Junior', '147', '159'],
  Mitsubishi: ['ASX', 'Outlander', 'Space Star', 'Eclipse Cross', 'Colt', 'L200', 'Pajero'],
  Lexus: ['UX', 'NX', 'CT', 'RX', 'LBX', 'IS', 'ES'],
  'Land Rover': ['Range Rover Evoque', 'Discovery Sport', 'Range Rover Sport', 'Defender', 'Range Rover Velar', 'Freelander', 'Discovery'],
  Porsche: ['Macan', 'Cayenne', '911', 'Taycan', 'Panamera', 'Boxster', 'Cayman'],
  Jaguar: ['E-Pace', 'F-Pace', 'XE', 'XF', 'I-Pace', 'F-Type'],
  Lancia: ['Ypsilon', 'Delta', 'Musa'],
  Chevrolet: ['Spark', 'Aveo', 'Cruze', 'Captiva', 'Orlando', 'Matiz', 'Trax'],
  Subaru: ['Forester', 'XV', 'Outback', 'Impreza', 'Crosstrek'],
  BYD: ['Dolphin', 'Atto 3', 'Seal', 'Seal U', 'Atto 2'],
  Alpine: ['A110', 'A290'],
  Abarth: ['500', '595', '695', '600e'],
  Saab: ['9-3', '9-5'],
  Lada: ['Niva', 'Granta'],
  Ssangyong: ['Tivoli', 'Korando', 'Rexton'],
  Iveco: ['Daily'],
  Isuzu: ['D-Max'],
  Leapmotor: ['T03', 'C10', 'B10'],
  Polestar: ['Polestar 2', 'Polestar 3', 'Polestar 4'],
  'Lynk & Co': ['01', '02'],
  Xpeng: ['G6', 'G9'],
  KGM: ['Tivoli', 'Torres', 'Korando'],
  Infiniti: ['Q30', 'QX30', 'Q50'],
  Daihatsu: ['Sirion', 'Terios', 'Cuore'],
  Rover: ['25', '75', '200'],
  Chrysler: ['Voyager', 'PT Cruiser', '300C'],
  Dodge: ['Journey', 'Caliber', 'Nitro'],
  Maserati: ['Ghibli', 'Levante', 'Grecale'],
  Aixam: ['City', 'Coupé', 'Crossline', 'Minauto'],
  Ligier: ['JS50', 'JS60', 'Myli'],
};

/** Sans accents ni casse ni ponctuation, pour retrouver « citroen », « CITROËN » ou « c 3 ». */
const cle = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Nombre de fautes de frappe entre deux mots (lettre en trop, en moins, changée, ou deux lettres inversées), plafonné à max + 1. */
function fautes(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant: number[] = [];
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(ligne[j]! + 1, suivante[j - 1]! + 1, ligne[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, avant[j - 2]! + 1);
      suivante.push(d);
    }
    avant = ligne;
    ligne = suivante;
  }
  return ligne[b.length]!;
}

/**
 * Propositions pour ce qui est tapé : d'abord ce qui commence pareil, puis ce qui le contient ; rien de tapé = les plus courantes.
 * Si rien ne correspond, ce qui y ressemble à une faute de frappe près (« peugot », « renualt », « megan ») : une faute
 * à partir de quatre lettres, deux à partir de six, comparée au nom entier.
 */
export function proposer(liste: string[], saisie: string, max: number): string[] {
  const s = cle(saisie);
  if (!s) return liste.slice(0, max);
  const debut = liste.filter((x) => cle(x).startsWith(s));
  const dedans = liste.filter((x) => !cle(x).startsWith(s) && cle(x).includes(s));
  const exacts = [...debut, ...dedans];
  // Une saisie avec des chiffres (« 1008 », « xc70 ») désigne un modèle précis : on ne propose pas ses voisins.
  if (exacts.length || s.length < 4 || /\d/.test(s)) return exacts.slice(0, max);
  const tolere = s.length >= 6 ? 2 : 1;
  const proches = liste.map((x) => ({ x, d: fautes(s, cle(x), tolere) })).filter((p) => p.d <= tolere);
  return proches.sort((a, b) => a.d - b.d).map((p) => p.x).slice(0, max);
}

export const NOMS_MARQUES = Object.keys(MARQUES);

/** La marque connue qui correspond à ce qui est tapé (« renault », « RENAULT »), ou null. */
export function marqueConnue(saisie: string): string | null {
  const s = cle(saisie);
  if (!s) return null;
  return ALIAS[s] ?? NOMS_MARQUES.find((m) => cle(m) === s) ?? null;
}
/** Synonymes courants de la carte grise ou de l'usage. */
const ALIAS: Record<string, string> = { vw: 'Volkswagen', volkswagon: 'Volkswagen', wolkswagen: 'Volkswagen', mercedesbenz: 'Mercedes', benz: 'Mercedes', merco: 'Mercedes', citroen: 'Citroën', dsautomobiles: 'DS', landrover: 'Land Rover', rangerover: 'Land Rover', alfa: 'Alfa Romeo', lynkco: 'Lynk & Co', lynk: 'Lynk & Co', chevy: 'Chevrolet', bmwi: 'BMW', ssangyong: 'Ssangyong' };

export const modelesDe = (marque: string): string[] => MARQUES[marqueConnue(marque) ?? ''] ?? [];

export interface VoitureProposee { marque: string; modele: string }

/**
 * Ce qui est tapé dans le champ Marque est souvent le modèle (« clio », « 208 ») ou les deux (« renault clio »).
 * Propose alors la voiture entière, les marques les plus diffusées d'abord. Deux caractères au moins.
 */
export function proposerVoitures(saisie: string, max: number): VoitureProposee[] {
  const s = cle(saisie);
  if (s.length < 2) return [];
  // « renault clio », « peugeot 2 » : une marque connue, puis le début d'un modèle.
  for (const marque of NOMS_MARQUES) {
    const m = cle(marque);
    const noms = [m, ...Object.entries(ALIAS).filter(([, v]) => v === marque).map(([k]) => k)];
    const nom = noms.find((n) => s.startsWith(n) && s.length > n.length);
    if (!nom) continue;
    const reste = s.slice(nom.length);
    const modeles = MARQUES[marque]!.filter((x) => cle(x).startsWith(reste));
    if (modeles.length) return modeles.slice(0, max).map((modele) => ({ marque, modele }));
    // « citroen c4 picaso » : la marque est sûre, le modèle à une faute près (les chiffres, eux, doivent être les bons).
    const chiffres = (t: string) => t.replace(/\D/g, '');
    const proches = reste.length >= 4 ? MARQUES[marque]!.filter((x) => chiffres(cle(x)) === chiffres(reste) && fautes(reste, cle(x), 1) <= 1) : [];
    if (proches.length) return proches.slice(0, max).map((modele) => ({ marque, modele }));
  }
  const exacts: VoitureProposee[] = [];
  const debuts: VoitureProposee[] = [];
  for (const marque of NOMS_MARQUES) for (const modele of MARQUES[marque]!) {
    const c = cle(modele);
    if (c === s) exacts.push({ marque, modele });
    else if (c.startsWith(s)) debuts.push({ marque, modele });
  }
  // Un nom de marque en cours de frappe (« re », « peu ») n'est pas un modèle : les marques proposées suffisent,
  // sauf si c'est exactement un modèle (« c-hr » commence comme Chrysler, mais c'est une Toyota).
  if (NOMS_MARQUES.some((m) => cle(m).startsWith(s))) return exacts.filter((v) => cle(v.marque) !== s).slice(0, max);
  const trouves = [...exacts, ...debuts];
  if (trouves.length || s.length < 4 || /\d/.test(s)) return trouves.slice(0, max);
  // À une faute de frappe près (« megan », « sendero », « twigo »).
  const proches: (VoitureProposee & { d: number })[] = [];
  for (const marque of NOMS_MARQUES) for (const modele of MARQUES[marque]!) {
    const d = fautes(s, cle(modele), 1);
    if (d <= 1) proches.push({ marque, modele, d });
  }
  return proches.slice(0, max).map(({ marque, modele }) => ({ marque, modele }));
}

/** Modèles qui n'existent qu'en électrique : l'énergie est alors connue sans la demander (pas de vidange à rappeler). */
const TOUT_ELECTRIQUE: Record<string, string[] | true> = {
  // Ni la R5, la R4, l'Ami ou la Topolino (les anciennes roulent à l'essence), ni les modèles qui existent aussi
  // en hybride ou avec un prolongateur d'autonomie (i3, Mégane E-Tech, Atto 2, Polestar 1).
  Tesla: true, Xpeng: true,
  Polestar: ['Polestar 2', 'Polestar 3', 'Polestar 4'],
  Leapmotor: ['T03'],
  Renault: ['Zoe', 'Scénic E-Tech', 'Twizy'],
  Peugeot: ['iOn'],
  Citroën: ['C-Zero'],
  Dacia: ['Spring'],
  Volkswagen: ['ID.3', 'ID.4', 'ID.5', 'ID.7', 'ID. Buzz', 'e-Up!'],
  Toyota: ['bZ4X'],
  Ford: ['Mustang Mach-E'],
  Fiat: ['500e'],
  BMW: ['iX1', 'i4', 'iX3', 'iX', 'i5'],
  Mercedes: ['EQA', 'EQB', 'EQC', 'EQE'],
  Audi: ['Q4 e-tron', 'e-tron', 'Q6 e-tron'],
  Nissan: ['Leaf', 'Ariya'],
  Hyundai: ['Ioniq 5', 'Ioniq 6', 'Inster'],
  Kia: ['EV6', 'EV3', 'EV9', 'e-Niro'],
  Skoda: ['Enyaq'],
  Mini: ['Aceman'],
  MG: ['MG4', 'MG5', 'Marvel R', 'MG S5', 'Cyberster'],
  Volvo: ['EX30', 'EX40', 'EX90'],
  Honda: ['e'],
  Cupra: ['Born', 'Tavascan', 'Raval'],
  Smart: ['#1', '#3'],
  Porsche: ['Taycan'],
  Jaguar: ['I-Pace'],
  BYD: ['Dolphin', 'Atto 3', 'Seal'],
  Alpine: ['A290'],
  Abarth: ['600e'],
};
/** Modèles vendus surtout (ou aussi) en utilitaire : la question est posée, rien n'est supposé (un Kangoo peut être une voiture particulière). */
const FOURGONS = /^(e-?)?(trafic|master|kangoo|express|jumpy|jumper|berlingo|expert|boxer|partner|rifter|transit|ranger|vito|sprinter|citan|ducato|doblo|scudo|fiorino|talento|caddy|transporter|crafter|amarok|vivaro|movano|combo|nv ?\d+|primastar|interstar|townstar|navara|proace|hilux|daily|dokker|duster|l200|d-?max)\b/i;
/** Marques de deux-roues seulement (Yamaha, Ducati…) : la moto est proposée d'office. Honda, BMW, Suzuki font les deux : on demande. */
const MOTOS_SEULES = /^(yamaha|kawasaki|ducati|ktm|harley|harley[- ]davidson|triumph|aprilia|piaggio|vespa|royal enfield|mv agusta|husqvarna|benelli|kymco|sym|peugeot motocycles|moto guzzi|indian|zontes|voge|cf ?moto|super soco|niu|gilera|derbi|beta|sherco|fantic|mash|rieju|daelim|hyosung)$/;
const MOTOS_AUSSI = /^(honda|bmw|suzuki|peugeot)$/;
export function deuxRouesProbable(marque: string, modele: string): 'oui' | 'peut-etre' | 'non' {
  const m = marque.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (MOTOS_SEULES.test(m)) return 'oui';
  // « CB 500 », « R 1250 GS », « Burgman 125 », « Django 125 » : chez ces marques, un modèle de deux-roues se reconnaît à sa cylindrée.
  if (MOTOS_AUSSI.test(m) && /\b(50|125|250|300|350|400|500|600|650|700|750|800|850|900|1000|1100|1200|1250|1300)\b|\b(cb|cbr|nc|pcx|forza|sh|africa|gs|gsx|burgman|v-?strom|hayabusa|django|tweet|kisbee|metropolis|xp400)\b/i.test(modele)) return 'peut-etre';
  return 'non';
}

export function peutEtreUtilitaire(modele: string): boolean {
  return FOURGONS.test(modele.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}

export function toutElectrique(marque: string, modele: string): boolean {
  const connue = marqueConnue(marque);
  // « e-208 », « ë-C4 », « e-Golf » : le préfixe dit l’électrique (sauf e-Power, E-Tech et e-Hybrid, qui gardent un moteur thermique).
  // Seulement les formes connues : « E-Pace », « E-Type » ou « e-HEV » ne sont pas électriques.
  if (/^[eë]-(\d{3,4}|c\d|golf|up!?|niro|soul|berlingo|rifter|partner|expert|jumpy|traveller|spacetourer|mehari|tron|legend)$/iu.test(modele.trim().replace(/\s+/g, ''))) return true;
  const liste = connue ? TOUT_ELECTRIQUE[connue] : undefined;
  if (!liste) return false;
  return liste === true || liste.some((m) => cle(m) === cle(modele));
}
