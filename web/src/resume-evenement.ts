/**
 * Historique : une ligne se lit sans la déplier (« Vidange et filtre à huile · 189,90 € »).
 * Jamais de valeur nue (« 07/11/2026 », « 14 500,00 € ») : chaque valeur dit ce qu'elle est.
 * Rien n'est déduit : uniquement ce qui a été lu ou noté. Une amende n'est jamais présentée comme payée.
 */
export interface FaitResume { predicat: string; libelle: string; valeur: string; active?: boolean }

const court = (t: string, max = 64) => {
  if (t.length <= max) return t;
  const i = t.lastIndexOf(' ', max);
  return `${t.slice(0, i > 0 ? i : max).replace(/[\s,;:(]+$/u, '')}…`;
};
const majuscule = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
const VALEUR_NUE = /^[\d\s  .,/:-]+(€|km|%)?$/u;

/** Titre plus parlant que « Note » quand le contenu le permet. */
export function titreEvenement(titre: string, faits: FaitResume[]): string {
  if (faits.some((a) => a.predicat === 'achat.prix' || a.predicat === 'achat.date')) return 'Achat du véhicule';
  if (faits.length > 0 && faits.every((a) => a.predicat === 'revente.estimation')) return 'Valeur estimée';
  return titre;
}

export function resumeEvenement(type: string, faits: FaitResume[], titre = ''): string {
  // Une valeur seulement proposée (pas encore retenue) reste marquée : elle n'est jamais présentée comme acquise.
  const dit = (a: FaitResume) => `${a.valeur.trim()}${a.active === false ? ' (à vérifier)' : ''}`;
  const toutes = (p: string) => faits.filter((a) => a.predicat === p && a.valeur.trim()).map(dit);
  const une = (p: string) => toutes(p)[0] ?? null;
  const joindre = (...morceaux: (string | null | false | undefined)[]) => morceaux.filter(Boolean).join(' · ');
  const km = une('odometre.releve');

  if (type === 'facture' || type === 'devis') {
    const ops = toutes('operation.realisee');
    const sujets = ops.length ? ops : toutes('recommandation.atelier');
    const quoi = sujets.length ? `${court(sujets[0]!)}${sujets.length > 1 ? ` et ${sujets.length - 1} autre${sujets.length > 2 ? 's' : ''}` : ''}` : une('atelier.nom');
    const r = joindre(quoi, une(type === 'devis' ? 'cout.devis' : 'cout.facture'));
    if (r) return r;
  }
  if (type === 'pv_ct') {
    const resultat = une('ct.resultat')?.replace(/^R[ée]sultat\s*:\s*/iu, '');
    const defauts = toutes('ct.defaut').length;
    const r = joindre(resultat && majuscule(resultat), defauts > 0 && `${defauts} défaillance${defauts > 1 ? 's' : ''}`, km);
    if (r) return r;
  }
  if (type === 'attestation_assurance') {
    const fin = une('assurance.fin');
    const r = joindre(une('assurance.assureur'), fin && `valable jusqu’au ${fin}`);
    if (r) return r;
  }
  if (type === 'avis_contravention') {
    const infraction = une('contravention.infraction');
    const montant = une('contravention.montant_forfaitaire');
    const r = joindre(infraction && majuscule(court(infraction)), montant && `amende indiquée de ${montant}`);
    if (r) return r;
  }
  if (type === 'avis_fps') {
    const montant = une('stationnement.montant');
    const limite = une('stationnement.date_limite');
    const r = joindre(montant && `forfait indiqué de ${montant}`, limite && `date limite indiquée le ${limite}`);
    if (r) return r;
  }
  const pleins = toutes('energie.plein');
  if (pleins.length > 1) return `${pleins.length} pleins ou recharges`;
  if (faits.some((a) => a.predicat === 'achat.prix')) return joindre(une('achat.prix') && `Prix d’achat : ${une('achat.prix')}`, km);

  // Cas général : les deux premières informations, étiquetées quand la valeur seule ne dit rien.
  // Une valeur déjà dite par le titre (« Kilométrage : 97 244 km ») n'est pas répétée à côté.
  const neufs = faits.filter((a) => !(titre && a.valeur.trim() && titre.includes(a.valeur.trim())));
  return neufs.slice(0, 2).map((a) => (VALEUR_NUE.test(a.valeur.trim()) && a.predicat !== 'odometre.releve' && a.libelle !== titre ? `${a.libelle} : ${dit(a)}` : a.active === false ? dit(a) : court(a.valeur.trim()))).join(' · ');
}
