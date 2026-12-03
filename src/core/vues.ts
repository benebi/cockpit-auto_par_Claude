import { assertionsDe, estActive, texteValeur, type Etat } from './etat.js';
import type { Assertion } from './types.js';

const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface VueKilometrage {
  releves: { date: string; km: number; assertion: Assertion }[];
  dernier: { date: string; km: number; ageJours: number; nature: Assertion['nature'] } | null;
  /** Kilomètres par jour observés entre le premier et le dernier relevé (null si moins de 2 relevés). */
  rythmeJournalier: number | null;
  /** Le rythme vient de « je roule environ 25 000 km par an », pas de deux relevés. */
  rythmeDeclare?: number;
  /** Estimation du jour : jamais enregistrée comme relevé. */
  estimationAujourdhui: number | null;
  incoherences: string[];
}

/** Réponse donnée à peu près (« il y a 6 mois ») : le texte de la déclaration dit « vers novembre 2025 », jamais un jour. */
export const DECLARATION_APPROX = /^Déclaré par vous : .* vers [a-zéû]+ \d{4}\b/;

export function vueKilometrage(etat: Etat, vehiculeId: string, aujourdhui: string): VueKilometrage {
  const releves = assertionsDe(etat, vehiculeId, 'odometre.releve')
    .filter((a) => a.valeur.type === 'nombre' && a.dateEffet)
    .map((a) => ({ date: a.dateEffet as string, km: (a.valeur as { nombre: number }).nombre, assertion: a }))
    .sort((x, y) => x.date.localeCompare(y.date) || x.km - y.km);
  const incoherences: string[] = [];
  for (let i = 1; i < releves.length; i++) {
    const p = releves[i - 1]!;
    const c = releves[i]!;
    if (c.km < p.km) incoherences.push(`${c.km.toLocaleString('fr-FR')} km le ${c.date.split('-').reverse().join('/')}, après ${p.km.toLocaleString('fr-FR')} km le ${p.date.split('-').reverse().join('/')}. Retirez le relevé faux dans « Derniers ajouts »`);
  }
  const d = releves.at(-1);
  // Le rythme se lit sur les deux dernières années : le 0 km de la mise en circulation (« d'origine ») ou un relevé d'il y a dix ans
  // ne doivent pas noyer le rythme d'aujourd'hui. Sans relevé assez ancien dans cette fenêtre, le plus ancien sert.
  // Un kilométrage daté « à peu près » (« vidange vers juin à 98 000 », ou daté d'après les relevés) ne sert d'appui au rythme
  // que faute de relevé daté : sinon, une date estimée sur la moyenne depuis la mise en circulation effacerait le rythme d'aujourd'hui.
  const approx = (r: (typeof releves)[number]) => DECLARATION_APPROX.test(etat.lots.get(r.assertion.lotId)?.explication ?? '');
  const fenetre = d ? releves.filter((r) => joursEntre(r.date, d.date) <= 730 && joursEntre(r.date, d.date) >= 14) : [];
  const recents = fenetre.some((r) => !approx(r)) && !approx(d!) ? fenetre.filter((r) => !approx(r)) : fenetre;
  const premier = recents[0] ?? releves[0];
  let rythme: number | null = null;
  // Deux relevés à quelques jours d'écart ne disent rien d'un rythme : un week-end de route ne fait pas 100 000 km par an.
  if (d && premier && joursEntre(premier.date, d.date) >= 14 && d.km >= premier.km) rythme = (d.km - premier.km) / joursEntre(premier.date, d.date);
  // Par prudence, le rythme des six derniers mois l'emporte s'il est plus rapide (nouveau travail, plus d'autoroute) :
  // sinon les rappels au kilométrage arriveraient après le dépassement. Il faut au moins deux mois de relevés pour le lire.
  const sixMois = d ? recents.filter((r) => joursEntre(r.date, d.date) <= 183 && joursEntre(r.date, d.date) >= 60 && !approx(r)) : [];
  const rythmeRecent = d && sixMois[0] && d.km >= sixMois[0].km ? (d.km - sixMois[0].km) / joursEntre(sixMois[0].date, d.date) : null;
  // Un écart franc seulement (plus d'un tiers) : de petites variations ne doivent pas faire bouger toutes les dates.
  if (rythme !== null && rythmeRecent !== null && rythmeRecent > rythme * 1.33) rythme = rythmeRecent;
  // « Je roule environ 25 000 km par an » : à défaut de deux relevés, ou dit après le dernier, c'est le rythme retenu.
  const declare = assertionsDe(etat, vehiculeId, 'usage.km_annuel').filter((a) => a.valeur.type === 'nombre').sort((x, y) => (x.dateEffet ?? '').localeCompare(y.dateEffet ?? '')).at(-1);
  const parAn = declare ? (declare.valeur as { nombre: number }).nombre : null;
  const rythmeDeclare = parAn && (rythme === null || (declare!.dateEffet ?? '') >= (d?.date ?? '')) ? parAn : null;
  if (rythmeDeclare) rythme = rythmeDeclare / 365;
  return {
    releves,
    dernier: d ? { date: d.date, km: d.km, ageJours: joursEntre(d.date, aujourdhui), nature: d.assertion.nature } : null,
    rythmeJournalier: rythme,
    ...(rythmeDeclare ? { rythmeDeclare } : {}),
    estimationAujourdhui: d && rythme !== null ? Math.round(d.km + rythme * joursEntre(d.date, aujourdhui)) : null,
    incoherences,
  };
}

export interface VueCouts {
  factureCentimes: number;
  nbFactures: number;
  paiementsConfirmesCentimes: number;
  /** Factures portant « acquittée » : déclaration du vendeur, paiement toujours inconnu. */
  mentionsAcquittees: number;
  devisCentimes: number;
  parAn: { annee: string; factureCentimes: number }[];
}

export function vueCouts(etat: Etat, vehiculeId: string): VueCouts {
  const somme = (p: string) =>
    assertionsDe(etat, vehiculeId, p).reduce((s, a) => s + (a.valeur.type === 'montant' ? a.valeur.centimes : 0), 0);
  const factures = assertionsDe(etat, vehiculeId, 'cout.facture');
  const parAn = new Map<string, number>();
  for (const f of factures) {
    const an = (f.dateEffet ?? 'date inconnue').slice(0, 4);
    parAn.set(an, (parAn.get(an) ?? 0) + (f.valeur.type === 'montant' ? f.valeur.centimes : 0));
  }
  return {
    factureCentimes: somme('cout.facture'),
    nbFactures: factures.length,
    paiementsConfirmesCentimes: somme('paiement.confirme'),
    mentionsAcquittees: assertionsDe(etat, vehiculeId, 'facture.mention_acquittee').length,
    devisCentimes: somme('cout.devis'),
    parAn: [...parAn].sort().map(([annee, factureCentimes]) => ({ annee, factureCentimes })),
  };
}

export interface VueCt {
  date: string;
  resultat: string | null;
  defauts: { code: string; libelle: string; gravite: string; clos: boolean; assertion: Assertion }[];
  /** Date limite de contre-visite lue sur le procès-verbal du contrôle périodique (jamais celle d'une contre-visite). */
  dateLimiteContreVisite: string | null;
  /** « Prochain contrôle avant le … » lu sur le procès-verbal : il fait foi devant le calcul. */
  dateValidite: string | null;
  /** La dernière visite est une contre-visite. */
  estContreVisite: boolean;
  /** Date du dernier contrôle périodique (hors contre-visite), base de la prochaine échéance. */
  dateControlePeriodique: string;
  /** Contrôle périodique donné au mois seulement (« mars 2025 ») : redit au mois, jamais comme un jour précis. */
  periodiqueAuMois?: boolean;
}

/** Dernier contrôle technique connu, avec ses défaillances et leur éventuelle clôture prouvée. */
export function vueDernierCt(etat: Etat, vehiculeId: string): VueCt | null {
  const dates = assertionsDe(etat, vehiculeId, 'ct.date').sort((a, b) => (b.dateEffet ?? '').localeCompare(a.dateEffet ?? ''));
  const dernier = dates[0];
  if (!dernier || dernier.valeur.type !== 'date') return null;
  const memeLot = (p: string) => assertionsDe(etat, vehiculeId, p).filter((a) => a.lotId === dernier.lotId);
  const clos = new Set(
    assertionsDe(etat, vehiculeId, 'ct.defaut_clos').map((a) => (a.valeur.type === 'texte' ? a.valeur.texte : '')),
  );
  const lotsCv = new Set(assertionsDe(etat, vehiculeId, 'ct.nature').filter((a) => a.valeur.type === 'texte' && a.valeur.texte === 'contre_visite').map((a) => a.lotId));
  const periodique = dates.find((a) => !lotsCv.has(a.lotId)) ?? dernier;
  const res = memeLot('ct.resultat')[0];
  // Le délai de contre-visite court depuis le contrôle périodique : une contre-visite défavorable ne le prolonge pas.
  const duLot = (p: string, lot: string) => assertionsDe(etat, vehiculeId, p).find((a) => a.lotId === lot);
  const lim = duLot('ct.date_limite_contre_visite', periodique.lotId);
  const validite = memeLot('ct.date_validite')[0] ?? duLot('ct.date_validite', periodique.lotId);
  return {
    date: dernier.valeur.date,
    resultat: res?.valeur.type === 'texte' ? res.valeur.texte : null,
    defauts: memeLot('ct.defaut').flatMap((a) =>
      a.valeur.type === 'defaut_ct'
        ? [{ code: a.valeur.code, libelle: a.valeur.libelle, gravite: a.valeur.gravite, clos: clos.has(`${a.lotId}:${a.valeur.code}`), assertion: a }]
        : [],
    ),
    dateLimiteContreVisite: lim?.valeur.type === 'date' ? lim.valeur.date : null,
    dateValidite: validite?.valeur.type === 'date' ? validite.valeur.date : null,
    estContreVisite: lotsCv.has(dernier.lotId),
    dateControlePeriodique: periodique.valeur.type === 'date' ? periodique.valeur.date : dernier.valeur.date,
    ...(DECLARATION_APPROX.test(etat.lots.get(periodique.lotId)?.explication ?? '') ? { periodiqueAuMois: true } : {}),
  };
}

export interface EvenementChronologie {
  lotId: string;
  date: string | null;
  titre: string;
  details: string[];
  etat: string;
}

export const TITRES: Record<string, string> = {
  carte_grise: 'Carte grise',
  facture: 'Facture',
  devis: 'Devis',
  pv_ct: 'Contrôle technique',
  attestation_assurance: "Attestation d’assurance",
  avis_contravention: 'Avis de contravention',
  avis_fps: 'Avis de paiement de stationnement',
  texte_libre: 'Note',
  ticket_energie: 'Ticket carburant ou recharge',
  etiquette_entretien: "Étiquette d'entretien",
  carnet_entretien: "Carnet d'entretien",
  releve_csv: 'Relevé de pleins',
  inconnu: 'Document à classer',
};

/** Chronologie : un événement par document ou saisie, du plus récent au plus ancien. */
export function chronologie(etat: Etat, vehiculeId: string): EvenementChronologie[] {
  const evts: EvenementChronologie[] = [];
  for (const lotId of etat.ordreLots) {
    const lot = etat.lots.get(lotId)!;
    if (lot.vehiculeId !== vehiculeId || lot.etat === 'annule') continue;
    const doc = etat.documents.get(lot.documentId);
    const as = [...etat.assertions.values()].filter((a) => a.lotId === lotId && a.statut !== 'retiree' && a.statut !== 'corrigee');
    const date =
      as.find((a) => a.predicat === 'ct.date' || a.predicat === 'document.date')?.dateEffet ??
      // Une mesure ou une intervention datée du jour, avec le compteur du dernier relevé (pris la veille) : la date est celle de l'entretien.
      as.find((a) => a.predicat !== 'odometre.releve' && a.dateEffet)?.dateEffet ??
      as.map((a) => a.dateEffet).filter((d): d is string => !!d).sort()[0] ??
      null;
    const details = as
      .filter((a) => !a.predicat.startsWith('vehicule.') && a.predicat !== 'document.date' && a.predicat !== 'titulaire.nom' && a.predicat !== 'ct.date')
      .map((a) => `${texteValeur(a)}${estActive(etat, a) ? '' : ' (à vérifier)'}`);
    let titre = TITRES[doc?.type ?? 'inconnu'] ?? 'Document';
    if (as.some((a) => a.predicat === 'ct.nature' && a.valeur.type === 'texte' && a.valeur.texte === 'contre_visite')) titre = 'Contre-visite';
    else if (as.some((a) => a.predicat === 'paiement.confirme')) titre = 'Paiement confirmé';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'energie.plein')) titre = 'Plein ou recharge';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'cout.depense')) titre = 'Dépense';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat.startsWith('pneu.'))) titre = 'Pneus';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'frein.mesure')) titre = 'Freins';
    else if (as.some((a) => a.predicat.startsWith('annonce.'))) titre = 'Annonce';
    else if (as.some((a) => a.predicat.startsWith('demarche.'))) titre = 'Démarche';
    else if (as.some((a) => a.predicat === 'vehicule.usage')) titre = 'Statut du véhicule';
    else if (as.some((a) => a.predicat === 'entretien.intervalle')) titre = "Rappel d’entretien";
    else if (as.some((a) => a.predicat === 'entretien.historique_inconnu')) {
      // « Je ne sais pas » dit sur quoi : deux réponses de suite ne se ressemblent plus dans « Derniers ajouts ».
      const sujet = ({ vidange: 'vidange', plaquettes: 'plaquettes de frein', pneus: 'pneus', ct: 'contrôle technique', 'ct-jamais': 'premier contrôle technique', 'pneus-avant': 'pneus avant', 'pneus-arriere': 'pneus arrière', 'plaquettes-avant': 'plaquettes avant', 'plaquettes-arriere': 'plaquettes arrière' } as Record<string, string>)[(() => { const v = as.find((x) => x.predicat === 'entretien.historique_inconnu')!.valeur; return v.type === 'texte' ? v.texte : ''; })()] ?? '';
      // « Pas encore passé » n'est pas un « je ne sais pas » : c'est une réponse, et elle dit le retard.
      const cleInconnu = (() => { const v = as.find((x) => x.predicat === 'entretien.historique_inconnu')!.valeur; return v.type === 'texte' ? v.texte : ''; })();
      titre = cleInconnu === 'ct-jamais' ? 'Premier contrôle technique pas encore passé' : `Je ne sais pas${sujet ? ` : ${sujet}` : ''}`;
    }
    else if (as.some((a) => a.predicat === 'pense_bete.note')) titre = 'Note';
    // Énergie ou mise en circulation précisées après coup : le titre dit laquelle, pas « Note » sans texte.
    else if (doc?.type === 'texte_libre' && as.length > 0 && as.every((a) => /^vehicule\.(energie|date_premiere_immatriculation|genre)$/.test(a.predicat))) titre = (lot.explication ?? '').replace(/^Déclaré par vous : /, '').replace(/\.$/, '') || 'Voiture précisée';
    // Ce qui a été dit à la main porte son nom, pas « Note » : la création de la voiture, un entretien, un contrôle.
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'vehicule.marque')) titre = 'Voiture décrite à la main';
    // « Valable jusqu'en mars 2027 », dit le 16 novembre : ce n'est pas un contrôle passé le 16 novembre.
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'ct.date_validite') && !as.some((a) => a.predicat === 'ct.date')) titre = 'Validité du contrôle technique';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'ct.date')) titre = 'Contrôle technique';
    // « D’origine » : jamais changé depuis la mise en circulation. Ce n'est pas un remplacement à 0 km, c'est une réponse.
    else if (doc?.type === 'texte_libre' && /d’origine, jamais chang/.test(lot.explication)) titre = 'D’origine, jamais changé';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'operation.realisee')) titre = 'Entretien fait';
    else if (as.some((a) => a.predicat === 'pense_bete.fait')) titre = 'Note faite';
    else if (doc?.type === 'texte_libre' && as.some((a) => a.predicat === 'observation.symptome')) titre = 'Note';
    else if (doc?.type === 'texte_libre' && as.every((a) => a.predicat === 'odometre.releve')) titre = `Kilométrage${as[0]?.valeur.type === 'nombre' ? ` : ${as[0].valeur.nombre.toLocaleString('fr-FR')} km` : ''}`;
    const detailsDits = titre === 'D’origine, jamais changé' || /vignette au mois/.test(lot.explication) ? [lot.explication.replace(/^Déclaré par vous : /, '').replace(/\.$/, '')]
      // « Je ne sais pas » : le sujet est déjà dans le titre, pas de « ct » brut en dessous.
      : titre.startsWith('Je ne sais pas') || titre.startsWith('Premier contrôle technique pas encore') ? [] : details;
    evts.push({ lotId, date, titre, details: detailsDits, etat: lot.etat });
  }
  return evts.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

export interface PleinVue {
  assertionId: string;
  date: string;
  km: number | null;
  vecteur: string;
  quantite: number;
  unite: string;
  centimes: number | null;
  complet: boolean;
  lieu?: string;
  /** Consommation du plein-à-plein qui se termine ici (L ou kWh /100 km). */
  conso: number | null;
}

export interface VueEnergie {
  pleins: PleinVue[];
  totaux: { unite: string; quantite: number; centimes: number }[];
  /** Consommation moyenne pondérée par unité, sur les intervalles plein-à-plein mesurés. */
  consommation: { unite: string; parCent: number; kmMesures: number; methode: 'plein_a_plein' | 'approximation' }[];
  coutParCentKm: number | null;
  /** Part des kilomètres parcourus pour lesquels l'énergie consommée est connue. */
  couverture: number | null;
}

export function vueEnergie(etat: Etat, vehiculeId: string): VueEnergie {
  const kmParLot = new Map<string, number>();
  for (const a of assertionsDe(etat, vehiculeId, 'odometre.releve')) {
    if (a.valeur.type === 'nombre' && a.preuve) kmParLot.set(`${a.lotId}|${a.preuve.debut}`, a.valeur.nombre);
    if (a.valeur.type === 'nombre') kmParLot.set(a.lotId, a.valeur.nombre);
  }
  const pleins: PleinVue[] = assertionsDe(etat, vehiculeId, 'energie.plein')
    .flatMap((a) =>
      a.valeur.type === 'plein' && a.dateEffet
        ? [{
            assertionId: a.id, date: a.dateEffet,
            km: kmParLot.get(`${a.lotId}|${a.preuve?.debut}`) ?? kmParLot.get(a.lotId) ?? null,
            vecteur: a.valeur.vecteur, quantite: a.valeur.quantite, unite: a.valeur.unite, centimes: a.valeur.centimes,
            complet: a.valeur.complet, lieu: a.valeur.lieu, conso: null,
          }]
        : [],
    )
    .sort((x, y) => x.date.localeCompare(y.date) || (x.km ?? 0) - (y.km ?? 0));

  const consommation: VueEnergie['consommation'] = [];
  let kmCouverts = 0;
  for (const unite of [...new Set(pleins.map((p) => p.unite))]) {
    const serie = pleins.filter((p) => p.unite === unite);
    let depuis: PleinVue | null = null;
    let cumul = 0;
    let q = 0;
    let km = 0;
    for (const p of serie) {
      cumul += p.quantite;
      if (p.complet && p.km !== null) {
        if (depuis && depuis.km !== null && p.km > depuis.km) {
          p.conso = (cumul / (p.km - depuis.km)) * 100;
          q += cumul;
          km += p.km - depuis.km;
        }
        depuis = p;
        cumul = 0;
      }
    }
    if (km > 0) {
      consommation.push({ unite, parCent: (q / km) * 100, kmMesures: km, methode: 'plein_a_plein' });
      kmCouverts += km;
    } else {
      const avecKm = serie.filter((p) => p.km !== null);
      const premier = avecKm[0];
      const dernier = avecKm.at(-1);
      if (premier && dernier && dernier.km! > premier.km!) {
        const quantite = serie.filter((p) => p.date > premier.date && p.date <= dernier.date).reduce((s, p) => s + p.quantite, 0);
        consommation.push({ unite, parCent: (quantite / (dernier.km! - premier.km!)) * 100, kmMesures: dernier.km! - premier.km!, methode: 'approximation' });
      }
    }
  }
  const totaux = [...new Set(pleins.map((p) => p.unite))].map((unite) => ({
    unite,
    quantite: pleins.filter((p) => p.unite === unite).reduce((s, p) => s + p.quantite, 0),
    centimes: pleins.filter((p) => p.unite === unite).reduce((s, p) => s + (p.centimes ?? 0), 0),
  }));
  const kmTous = pleins.filter((p) => p.km !== null).map((p) => p.km!);
  const distance = kmTous.length > 1 ? Math.max(...kmTous) - Math.min(...kmTous) : 0;
  const coutTotal = pleins.slice(1).reduce((s, p) => s + (p.centimes ?? 0), 0);
  return {
    pleins,
    totaux,
    consommation,
    coutParCentKm: distance > 0 && pleins.every((p) => p.centimes !== null) ? (coutTotal / distance) * 100 : null,
    couverture: distance > 0 ? Math.min(1, kmCouverts / distance) : null,
  };
}

export interface VueDepenses {
  parCategorie: { categorie: string; centimes: number }[];
  parAnCategorie: { annee: string; categorie: string; centimes: number }[];
  lignes: { assertionId: string; date: string | null; categorie: string; libelle: string; centimes: number; statut: 'facture' | 'declare' | 'devis'; paiement: 'confirme' | 'acquittee_declaree' | 'inconnu' | 'sans_objet'; lotId: string }[];
  totalCentimes: number;
  /** Coût au kilomètre sur la période couverte par les relevés (null si inconnu). */
  coutParKm: number | null;
  distance: number;
}

/** Toutes les dépenses connues, par catégorie et par année, avec l'état du paiement. */
export function vueDepenses(etat: Etat, vehiculeId: string): VueDepenses {
  const lignes: VueDepenses['lignes'] = [];
  const acquittees = new Set(assertionsDe(etat, vehiculeId, 'facture.mention_acquittee').map((a) => a.lotId));
  const paiements = assertionsDe(etat, vehiculeId, 'paiement.confirme');
  for (const a of assertionsDe(etat, vehiculeId, 'cout.facture')) {
    if (a.valeur.type !== 'montant') continue;
    const atelier = assertionsDe(etat, vehiculeId, 'atelier.nom').find((x) => x.lotId === a.lotId);
    const montant = a.valeur.centimes;
    const paye = paiements.some((p) => p.valeur.type === 'montant' && p.valeur.centimes === montant);
    lignes.push({
      assertionId: a.id, date: a.dateEffet, categorie: 'entretien', libelle: atelier ? texteValeur(atelier) : 'Facture', centimes: montant,
      statut: 'facture', paiement: paye ? 'confirme' : acquittees.has(a.lotId) ? 'acquittee_declaree' : 'inconnu', lotId: a.lotId,
    });
  }
  for (const a of assertionsDe(etat, vehiculeId, 'cout.depense')) {
    if (a.valeur.type !== 'montant') continue;
    lignes.push({ assertionId: a.id, date: a.dateEffet, categorie: a.valeur.categorie ?? 'autre', libelle: a.preuve?.extrait ?? 'Dépense', centimes: a.valeur.centimes, statut: 'declare', paiement: 'sans_objet', lotId: a.lotId });
  }
  for (const a of assertionsDe(etat, vehiculeId, 'energie.plein')) {
    if (a.valeur.type !== 'plein' || a.valeur.centimes === null) continue;
    lignes.push({ assertionId: a.id, date: a.dateEffet, categorie: 'energie', libelle: texteValeur(a), centimes: a.valeur.centimes, statut: 'declare', paiement: 'sans_objet', lotId: a.lotId });
  }
  lignes.sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''));
  const agreg = new Map<string, number>();
  const agregAn = new Map<string, number>();
  for (const l of lignes) {
    agreg.set(l.categorie, (agreg.get(l.categorie) ?? 0) + l.centimes);
    const cle = `${(l.date ?? '????').slice(0, 4)}|${l.categorie}`;
    agregAn.set(cle, (agregAn.get(cle) ?? 0) + l.centimes);
  }
  // Coût au km sur les 12 derniers mois connus : dépenses de la période / distance relevée sur la période.
  const releves = assertionsDe(etat, vehiculeId, 'odometre.releve')
    .flatMap((a) => (a.valeur.type === 'nombre' && a.dateEffet ? [{ date: a.dateEffet, km: a.valeur.nombre }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
  const fin = releves.at(-1);
  let distance = 0;
  let depensesPeriode = 0;
  if (fin) {
    const debutPeriode = new Date(Date.parse(fin.date) - 365 * 86_400_000).toISOString().slice(0, 10);
    const avant = [...releves].reverse().find((r) => r.date <= debutPeriode) ?? releves[0]!;
    distance = fin.km - avant.km;
    depensesPeriode = lignes.filter((l) => (l.date ?? '') > avant.date && (l.date ?? '') <= fin.date).reduce((s, l) => s + l.centimes, 0);
  }
  const total = lignes.reduce((s, l) => s + l.centimes, 0);
  return {
    parCategorie: [...agreg].map(([categorie, centimes]) => ({ categorie, centimes })).sort((a, b) => b.centimes - a.centimes),
    parAnCategorie: [...agregAn].map(([k, centimes]) => ({ annee: k.split('|')[0]!, categorie: k.split('|')[1]!, centimes })).sort((a, b) => a.annee.localeCompare(b.annee)),
    lignes,
    totalCentimes: total,
    coutParKm: distance > 0 ? depensesPeriode / 100 / distance : null,
    distance,
  };
}
