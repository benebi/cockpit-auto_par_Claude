/**
 * Marques et modèles courants sur les routes françaises, pour décrire sa voiture sans taper :
 * de simples propositions, classées par diffusion ; toute autre marque ou tout autre modèle s'écrit librement.
 */
export const MARQUES: Record<string, string[]> = {
  Renault: ['Clio', 'Captur', 'Mégane', 'Twingo', 'Scénic', 'Kadjar', 'Arkana', 'Austral', 'Zoe', 'Kangoo', 'Espace', 'Laguna', 'Modus', 'Koleos', 'Talisman', 'Trafic', 'Master', 'Symbioz', 'R5'],
  Peugeot: ['208', '2008', '308', '3008', '5008', '207', '206', '108', '107', '508', '307', '407', 'Partner', 'Rifter', '408', 'Expert', 'Boxer', '106', '1007'],
  Citroën: ['C3', 'C3 Aircross', 'C4', 'C5 Aircross', 'C1', 'Berlingo', 'C4 Picasso', 'C3 Picasso', 'C4 Cactus', 'C5', 'C2', 'Xsara Picasso', 'Saxo', 'Ami', 'C5 X', 'Jumpy', 'Jumper', 'DS3'],
  Dacia: ['Sandero', 'Duster', 'Logan', 'Jogger', 'Spring', 'Lodgy', 'Dokker', 'Bigster'],
  Volkswagen: ['Golf', 'Polo', 'Tiguan', 'T-Roc', 'T-Cross', 'Passat', 'Touran', 'Up!', 'ID.3', 'ID.4', 'Taigo', 'Caddy', 'Touareg', 'Coccinelle', 'Transporter'],
  Toyota: ['Yaris', 'Yaris Cross', 'C-HR', 'Corolla', 'Aygo', 'Aygo X', 'RAV4', 'Auris', 'Prius', 'Verso', 'Hilux', 'Proace'],
  Ford: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'C-Max', 'Ka', 'EcoSport', 'Mondeo', 'S-Max', 'Transit', 'Ranger', 'Mustang Mach-E'],
  Opel: ['Corsa', 'Astra', 'Mokka', 'Crossland', 'Grandland', 'Meriva', 'Zafira', 'Adam', 'Insignia', 'Agila', 'Vivaro', 'Combo'],
  Fiat: ['500', 'Panda', 'Tipo', '500X', 'Punto', '600', '500L', 'Doblo', 'Ducato', 'Bravo'],
  BMW: ['Série 1', 'Série 3', 'X1', 'Série 2', 'X3', 'Série 5', 'X2', 'X5', 'Série 4', 'i3', 'iX1', 'i4', 'X6'],
  Mercedes: ['Classe A', 'Classe C', 'GLA', 'Classe B', 'GLC', 'Classe E', 'CLA', 'GLB', 'Vito', 'Sprinter', 'Citan', 'EQA', 'Classe V'],
  Audi: ['A3', 'A1', 'Q3', 'A4', 'Q2', 'Q5', 'A5', 'A6', 'TT', 'Q7', 'Q4 e-tron', 'A2'],
  Nissan: ['Qashqai', 'Juke', 'Micra', 'X-Trail', 'Leaf', 'Note', 'Navara', 'Townstar', 'Ariya'],
  Hyundai: ['Tucson', 'i20', 'Kona', 'i10', 'i30', 'Bayon', 'ix35', 'Santa Fe', 'Ioniq', 'Ioniq 5', 'ix20'],
  Kia: ['Sportage', 'Picanto', 'Niro', 'Ceed', 'Stonic', 'Rio', 'XCeed', 'Sorento', 'EV6', 'EV3', 'Venga', 'Soul'],
  Seat: ['Ibiza', 'Leon', 'Arona', 'Ateca', 'Mii', 'Tarraco', 'Altea', 'Alhambra'],
  Skoda: ['Fabia', 'Octavia', 'Kamiq', 'Karoq', 'Kodiaq', 'Scala', 'Superb', 'Citigo', 'Enyaq', 'Yeti', 'Rapid'],
  Suzuki: ['Swift', 'Vitara', 'Ignis', 'S-Cross', 'Jimny', 'Alto', 'Celerio', 'Splash', 'SX4'],
  Mini: ['Mini', 'Countryman', 'Clubman', 'Cabrio', 'Paceman', 'Aceman'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  DS: ['DS 3', 'DS 7', 'DS 4', 'DS 3 Crossback', 'DS 5', 'DS 9'],
  MG: ['MG4', 'ZS', 'HS', 'MG3', 'MG5', 'Marvel R', 'EHS'],
  Volvo: ['XC40', 'XC60', 'V40', 'XC90', 'V60', 'EX30', 'S60', 'V90', 'C30'],
  Mazda: ['CX-5', 'Mazda2', 'Mazda3', 'CX-30', 'CX-3', 'MX-5', 'Mazda6', 'CX-60'],
  Honda: ['Jazz', 'Civic', 'HR-V', 'CR-V', 'e', 'ZR-V', 'Accord'],
  Jeep: ['Avenger', 'Renegade', 'Compass', 'Wrangler', 'Grand Cherokee', 'Cherokee'],
  Cupra: ['Formentor', 'Born', 'Leon', 'Ateca', 'Terramar', 'Tavascan'],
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
  Aixam: ['City', 'Coupé', 'Crossline', 'Minauto'],
  Ligier: ['JS50', 'JS60', 'Myli'],
};

/** Sans accents ni casse ni ponctuation, pour retrouver « citroen », « CITROËN » ou « c 3 ». */
const cle = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Propositions pour ce qui est tapé : d'abord ce qui commence pareil, puis ce qui le contient ; rien de tapé = les plus courantes. */
export function proposer(liste: string[], saisie: string, max: number): string[] {
  const s = cle(saisie);
  if (!s) return liste.slice(0, max);
  const debut = liste.filter((x) => cle(x).startsWith(s));
  const dedans = liste.filter((x) => !cle(x).startsWith(s) && cle(x).includes(s));
  return [...debut, ...dedans].slice(0, max);
}

export const NOMS_MARQUES = Object.keys(MARQUES);

/** La marque connue qui correspond à ce qui est tapé (« renault », « RENAULT »), ou null. */
export function marqueConnue(saisie: string): string | null {
  const s = cle(saisie);
  if (!s) return null;
  // Synonymes courants de la carte grise ou de l'usage.
  const alias: Record<string, string> = { vw: 'Volkswagen', mercedesbenz: 'Mercedes', citroen: 'Citroën', dsautomobiles: 'DS', landrover: 'Land Rover', alfa: 'Alfa Romeo' };
  return alias[s] ?? NOMS_MARQUES.find((m) => cle(m) === s) ?? null;
}

export const modelesDe = (marque: string): string[] => MARQUES[marqueConnue(marque) ?? ''] ?? [];
