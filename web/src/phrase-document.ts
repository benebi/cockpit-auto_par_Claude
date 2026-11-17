/**
 * Fin de scan : ce qui a été lu tient en une phrase à confirmer (« Vidange…, le 20/03/2026 à 88 120 km »).
 * Rien n'est deviné : la phrase ne reprend que des valeurs lues sur le document ; s'il en manque trop, pas de phrase.
 * Une amende ou un avis de stationnement n'est jamais présenté comme payé.
 */
export interface ValeurLue { predicat: string; valeur: string; dateEffet?: string | null }

const minuscule = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/u.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);
const court = (t: string, max = 60) => (t.length <= max ? t : `${t.slice(0, t.lastIndexOf(' ', max)).replace(/[\s,;:(]+$/u, '')}…`);

export function phraseDocument(type: string, lues: ValeurLue[]): string | null {
  const toutes = (p: string) => lues.filter((a) => a.predicat === p).map((a) => a.valeur.trim()).filter(Boolean);
  const une = (p: string) => toutes(p)[0] ?? null;
  const km = une('odometre.releve');
  const aKm = km ? ` à ${km}` : '';

  if (type === 'facture' || type === 'devis') {
    const date = une('document.date');
    const ops = toutes('operation.realisee');
    const montant = une(type === 'devis' ? 'cout.devis' : 'cout.facture');
    if (type === 'devis') return montant || date ? `Devis${date ? ` du ${date}` : ''}${montant ? ` : ${montant}` : ''}.` : null;
    if (ops.length && date) return `${court(ops[0]!)}${ops.length > 1 ? ` et ${ops.length - 1} autre${ops.length > 2 ? 's' : ''} opération${ops.length > 2 ? 's' : ''}` : ''}, le ${date}${aKm}.`;
    if (date && (km || montant)) return `Facture du ${date}${aKm}${montant ? ` : ${montant}` : ''}.`;
    return null;
  }
  if (type === 'pv_ct') {
    const date = une('ct.date');
    if (!date) return null;
    const resultat = une('ct.resultat')?.replace(/^R[ée]sultat\s*:\s*/iu, '');
    return `Contrôle technique du ${date}${aKm}${resultat ? ` : ${minuscule(resultat)}` : ''}.`;
  }
  if (type === 'carte_grise') {
    const nom = [une('vehicule.marque'), une('vehicule.modele')].filter(Boolean).join(' ');
    const plaque = une('vehicule.plaque');
    const mec = une('vehicule.date_premiere_immatriculation');
    if (!nom && !plaque) return null;
    return `${[nom, plaque].filter(Boolean).join(' · ')}${mec ? `, mise en circulation le ${mec}` : ''}.`;
  }
  if (type === 'attestation_assurance') {
    const fin = une('assurance.fin');
    const assureur = une('assurance.assureur');
    if (!fin) return null;
    return `Assurance${assureur ? ` ${assureur}` : ''}, valable jusqu’au ${fin}.`;
  }
  if (type === 'avis_contravention') {
    const date = une('contravention.date_infraction');
    const montant = une('contravention.montant_forfaitaire');
    if (!date && !montant) return null;
    return `Avis de contravention${date ? ` pour le ${date}` : ''}${montant ? ` : amende indiquée de ${montant}` : ''}.`;
  }
  if (type === 'avis_fps') {
    const montant = une('stationnement.montant');
    const limite = une('stationnement.date_limite');
    if (!montant && !limite) return null;
    return `Avis de stationnement${montant ? ` : forfait indiqué de ${montant}` : ''}${limite ? `, date limite indiquée le ${limite}` : ''}.`;
  }
  // Étiquette collée par l'atelier : ce qu'elle annonce, et la vidange faite qu'elle rappelle, confirmés du même geste.
  if (type === 'etiquette_entretien') {
    const prochain = une('entretien.prochain_annonce');
    if (!prochain) return null;
    const fait = lues.find((a) => a.predicat === 'operation.realisee');
    const quand = fait?.dateEffet && /^\d{4}-\d{2}-\d{2}$/.test(fait.dateEffet) ? ` le ${fait.dateEffet.slice(8, 10)}/${fait.dateEffet.slice(5, 7)}/${fait.dateEffet.slice(0, 4)}` : '';
    const nomFait = fait?.valeur.replace(/\s*\(étiquette\)$/u, '').trim();
    return `${prochain}.${nomFait ? ` ${nomFait} faite${quand}${aKm}.` : ''}`;
  }
  if (type === 'ticket_energie') {
    const plein = une('energie.plein');
    const date = une('document.date');
    return plein ? `${court(plein)}${date ? `, le ${date}` : ''}${aKm}.` : null;
  }
  return null;
}
