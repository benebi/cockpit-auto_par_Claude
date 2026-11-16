import { api } from './api';
import type { TypeToast } from './contexte';

interface Retour {
  notifier: (t: { type: TypeToast; titre: string; texte?: string; action?: { libelle: string; faire: () => void } }) => void;
  rafraichir: () => void;
}

type Proposition = { question: string; entretiens: Parameters<typeof api.entretienFait>[1][] };
const CLE = 'cockpit:propositions-notes';
const SEPT_JOURS = 7 * 86_400_000;
/**
 * La question « Mettre à jour vos rappels ? » ne vit pas que dans un bandeau : gardée sur ce téléphone, rattachée à sa note,
 * elle reste proposée sur la carte « Notes » après un rechargement (une semaine au plus). Commodité locale : sans stockage, rien ne casse.
 */
function lire(): Record<string, Proposition & { vehiculeId: string; le: number }> {
  try { const x = JSON.parse(localStorage.getItem(CLE) ?? '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; }
}
function ecrire(x: Record<string, Proposition & { vehiculeId: string; le: number }>) {
  try { localStorage.setItem(CLE, JSON.stringify(Object.fromEntries(Object.entries(x).filter(([, v]) => Date.now() - v.le < SEPT_JOURS)))); } catch { /* stockage indisponible */ }
}
export const propositionDeNote = (lotId: string): (Proposition & { vehiculeId: string }) | null => lire()[lotId] ?? null;
export const oublierProposition = (lotId: string) => { const x = lire(); delete x[lotId]; ecrire(x); };

/** Applique une proposition : un lot par entretien, tout annulé si l'un échoue. */
export async function appliquerProposition(cible: string, proposition: Proposition, { notifier, rafraichir }: Retour, noteLot?: string): Promise<void> {
  const faits: string[] = [];
  try {
    for (const e of proposition.entretiens) faits.push((await api.entretienFait(cible, e)).lotId);
    if (noteLot) oublierProposition(noteLot);
    notifier({ type: 'ok', titre: 'Rappels mis à jour', action: { libelle: 'Annuler', faire: async () => {
      try { for (const l of faits) await api.annulerLot(l); } catch (e) { notifier({ type: 'danger', titre: 'Annulation impossible', texte: (e as Error).message }); }
      rafraichir();
    } } });
  } catch (e) {
    for (const l of faits) await api.annulerLot(l).catch(() => undefined);
    notifier({ type: 'danger', titre: 'Rappels non mis à jour', texte: (e as Error).message });
  }
  rafraichir();
}

/**
 * Une note écrite n’importe où dans l’appli (barre « Écrire une note », carte « Notes » du cockpit) est comprise de la
 * même façon : ce qui est dit sans ambiguïté met le rappel à jour (annulable), au moindre doute une question d’un geste.
 */
/** « pour la PEUGEOT 308 » quand le garage compte plusieurs voitures : on sait laquelle a reçu la note (essais à froid). */
async function pourQuelleVoiture(vehiculeId: string | null | undefined): Promise<string> {
  if (!vehiculeId) return '';
  try {
    const { vehicules } = await api.vehicules();
    const possedes = vehicules.filter((v) => v.usage === 'possede');
    const v = possedes.find((x) => x.id === vehiculeId);
    if (possedes.length < 2 || !v) return '';
    const nom = [v.marque, v.modele].filter(Boolean).join(' ') || v.plaque;
    return nom ? ` pour la ${nom}` : '';
  } catch { return ''; }
}

export async function noterAvecRetour(texte: string, vehiculeId: string | undefined, { notifier, rafraichir }: Retour): Promise<void> {
  const r = await api.noter(texte, vehiculeId);
  const voiture = await pourQuelleVoiture(r.vehiculeId ?? vehiculeId);
  const annuler = async (lots: string[]) => {
    try { for (const l of lots) await api.annulerLot(l); } catch (e) { notifier({ type: 'danger', titre: 'Annulation impossible', texte: (e as Error).message }); }
    rafraichir();
  };
  const proposition = r.proposition;
  if (proposition && r.vehiculeId) {
    // Compris à un doute près : la note est gardée, et un seul geste met les rappels à jour. Rien n’est supposé.
    const cible = r.vehiculeId;
    if (r.lotId) { const x = lire(); x[r.lotId] = { ...proposition, vehiculeId: cible, le: Date.now() }; ecrire(x); }
    notifier({ type: 'info', titre: `Noté${voiture}`, texte: r.explication, action: { libelle: 'Oui', faire: () => appliquerProposition(cible, proposition, { notifier, rafraichir }, r.lotId ?? undefined) } });
  } else {
    const lots = r.lots ?? (r.lotId ? [r.lotId] : []);
    notifier({ type: r.etat === 'applique' ? 'ok' : 'attention', titre: r.etat === 'applique' ? `Noté${voiture}` : 'En attente', texte: r.explication, ...(lots.length ? { action: { libelle: 'Annuler', faire: () => annuler(lots) } } : {}) });
  }
}
