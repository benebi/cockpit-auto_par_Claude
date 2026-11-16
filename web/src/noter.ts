import { api } from './api';
import type { TypeToast } from './contexte';

interface Retour {
  notifier: (t: { type: TypeToast; titre: string; texte?: string; action?: { libelle: string; faire: () => void } }) => void;
  rafraichir: () => void;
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
    notifier({ type: 'info', titre: `Noté${voiture}`, texte: r.explication, action: { libelle: 'Oui', faire: async () => {
      const faits: string[] = [];
      try {
        for (const e of proposition.entretiens) faits.push((await api.entretienFait(cible, e)).lotId);
        notifier({ type: 'ok', titre: 'Rappels mis à jour', action: { libelle: 'Annuler', faire: () => annuler(faits) } });
      } catch (e) {
        for (const l of faits) await api.annulerLot(l).catch(() => undefined);
        notifier({ type: 'danger', titre: 'Rappels non mis à jour', texte: (e as Error).message });
      }
      rafraichir();
    } } });
  } else {
    const lots = r.lots ?? (r.lotId ? [r.lotId] : []);
    notifier({ type: r.etat === 'applique' ? 'ok' : 'attention', titre: r.etat === 'applique' ? `Noté${voiture}` : 'En attente', texte: r.explication, ...(lots.length ? { action: { libelle: 'Annuler', faire: () => annuler(lots) } } : {}) });
  }
}
