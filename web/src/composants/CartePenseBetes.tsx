import { useEffect, useRef, useState, type FormEvent } from 'react';
import { appliquerProposition, noterAvecRetour, propositionDeNote } from '../noter';
import { compteurDit, intervalleVidangeDit, kmParAnDit, lirePhrasesEntretien, rendezVousDit } from '../../../src/core/phraseEntretien.js';
import { Check, MessageSquareText, NotebookPen, Plus, Trash2, Undo2 } from 'lucide-react';
import { FeuilleGarage } from './FeuilleGarage';
import { api, dateFr, type PenseBete } from '../api';
import { dateLongue } from './dates';
import { useApp } from '../contexte';
import { echeanceDansLaNote } from '../echeanceNote';
import { ressembleASymptome } from '../../../src/core/symptome.js';
import { useModules } from '../modules';
import { delaiFr } from '../delai';

/** Comme côté application (LONGUEUR_NOTE) : une note dictée tient en entier. */
const LONGUEUR_NOTE = 600;

/**
 * Une note qui raconte un travail déjà fait (« vidange faite », « disques arrière changés ») n'est pas une tâche :
 * pas de bouton « Fait » à côté, elle se garde ou se supprime. Une note avec une échéance, ou qui dit « à faire », en garde un.
 */
const plat = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const dejaFait = (p: Pick<PenseBete, 'date' | 'km' | 'texte'>) => !p.date && !p.km
  && /\b(faite?s?|changee?s?|remplacee?s?|passee?s?|controlee?s?|reparee?s?|montee?s?|remise?s?|refaite?s?|purgee?s?|vidangee?s?|effectuee?s?)\b/.test(plat(p.texte))
  && !/\?|\b(a faire|a changer|a prevoir|a refaire|a controler|a surveiller|faut|faudra|prevoir|penser|rdv|rendez|bientot|pas encore)\b/.test(plat(p.texte));

const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;
const VISIBLES = 4;

function sousTitre(p: PenseBete, kmEstime: number | null = null) {
  if (p.origine === 'remarque') return ressembleASymptome(p.texte) ? `Remarque${p.noteLe ? ` du ${dateFr(p.noteLe)}` : ''}` : p.noteLe ? `Noté le ${dateFr(p.noteLe)}` : 'Note';
  const parts: string[] = [];
  if (p.etat === 'passe') return `Rendez-vous du ${dateFr(p.date!)}, passé`;
  if (p.date) parts.push(p.joursRestants === 0 ? 'prévu aujourd’hui' : `${p.joursRestants! < 0 ? 'prévu le' : 'le'} ${dateFr(p.date)}, ${delaiFr({ joursRestants: p.joursRestants! })}`);
  // Le relevé date : le reste se compte depuis le compteur estimé (celui qu'affiche le cockpit), dit « environ ».
  const resteEstime = p.km !== null && kmEstime !== null && p.kmRestants !== null && p.kmRestants > 0 ? p.km - kmEstime : null;
  if (p.km !== null && resteEstime !== null) parts.push(resteEstime <= 0 ? `à ${km(p.km)}, sans doute atteint` : `à ${km(p.km)}, encore environ ${km(resteEstime >= 1000 ? Math.round(resteEstime / 100) * 100 : resteEstime)}`);
  else if (p.km !== null) parts.push(p.kmRestants === null ? `à ${km(p.km)}` : p.kmRestants <= 0 ? `à ${km(p.km)}, atteint` : `à ${km(p.km)}, encore ${km(p.kmRestants)}`);
  return parts.join(' ou ') || (p.noteLe ? `Noté le ${dateFr(p.noteLe)}` : 'Sans date');
}

/**
 * Notes du véhicule, sur le cockpit : vos pense-bêtes (avec ou sans échéance) et les remarques
 * saisies dans « Noter » (« bruit en freinant »). Seul l’utilisateur les marque faites ; tout s’annule.
 */
export function CartePenseBetes({ vehiculeId, kmEstime = null }: { vehiculeId: string; kmEstime?: number | null }) {
  const { version, rafraichir, notifier } = useApp();
  const [liste, setListe] = useState<PenseBete[] | null>(null);
  const [texte, setTexte] = useState('');
  const [date, setDate] = useState('');
  const [kmCible, setKmCible] = useState('');
  const [echeance, setEcheance] = useState(false);
  const [faits, setFaits] = useState(false);
  const [tout, setTout] = useState(false);
  const [saisie, setSaisie] = useState(false);
  const [garage, setGarage] = useState(false);
  const envoi = useRef(false);
  const { actif } = useModules();
  useEffect(() => { api.penseBetes(vehiculeId).then(setListe).catch(() => setListe([])); }, [vehiculeId, version]);
  if (!liste || !actif('pensebetes')) return null;

  const fermerSaisie = () => { setSaisie(false); setEcheance(false); setTexte(''); setDate(''); setKmCible(''); };
  const ajouter = async (e: FormEvent) => {
    e.preventDefault();
    // Deux touchers de suite : une seule note, un seul entretien.
    if (envoi.current) return;
    envoi.current = true;
    try {
      // Un entretien dit en clair (« vidange faite hier ») est compris comme partout ailleurs : il met le rappel à jour. Le reste demeure un pense-bête.
      // Une note qui nomme une autre voiture du garage (« le compteur de la twingo… ») : comprise comme partout ailleurs, elle va chez elle.
      const plat = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const mots = new Set(plat(texte).split(/[^a-z0-9]+/));
      const autreNommee = !date && !kmCible && (await api.vehicules().catch(() => null))?.vehicules.some((v) => v.id !== vehiculeId && plat(String(v.modele ?? '')).split(/[^a-z0-9]+/).some((m) => (m.length >= 3 || (m.length === 2 && /[a-z]/.test(m) && /\d/.test(m))) && !/^\d+$/.test(m) && mots.has(m)));
      if (autreNommee || (!date && !kmCible && (/\bpneus?\b.*\b(hiver|neige|ete|été)\b/i.test(texte) || /^\s*(?:correction|corrige|erreur|je me suis tromp|faute de frappe)/i.test(plat(texte))))) await noterAvecRetour(texte, vehiculeId, { notifier, rafraichir });
      else if (!date && !kmCible && (lirePhrasesEntretien(texte, new Date().toLocaleDateString('sv-SE')) || rendezVousDit(texte, new Date().toLocaleDateString('sv-SE')) || compteurDit(texte) !== null || kmParAnDit(texte) !== null || intervalleVidangeDit(texte) !== null || /\b(pneus?|plaquettes?|freins?)\b.*\d(?:[.,]\d+)? ?mm\b|\bcontre[- ]?visite\b/i.test(texte)
        // « révision faite hier… plaquettes et pneus vérifiés OK » : un entretien dit, même mêlé de contrôles ; compris comme avec « Écrire une note ».
        || /\b(revision|vidange)\b[^.]*\bfaite?s?\b|\bfaite?s?\b[^.]*\b(revision|vidange)\b|\b(pneus?|plaquettes?|freins?)\b[^.;]{0,30}\b(ok|bons?|bonnes?|verifie\w*|controle\w*)\b/.test(plat(texte)))) await noterAvecRetour(texte, vehiculeId, { notifier, rafraichir });
      else {
        // « Liquide de refroidissement en mars », « courroie à 120 000 km » : l'échéance écrite suffit, sans ouvrir « Me le rappeler ».
        const dit = !date && !kmCible ? echeanceDansLaNote(texte, new Date().toLocaleDateString('sv-SE')) : null;
        const leJour = date || dit?.date || '';
        const leKm = kmCible || (dit?.km ? String(dit.km) : '');
        await api.noterPenseBete(vehiculeId, texte, leJour, leKm);
        notifier({ type: 'ok', titre: 'Rappel ajouté', ...(leJour ? { texte: `Vous serez prévenu avant le ${dateFr(leJour)}.` } : leKm ? { texte: `Vous serez prévenu à l’approche de ${Number(leKm).toLocaleString('fr-FR')} km.` } : { texte: 'Sans date ni kilométrage : il reste dans la liste, sans notification.' }) });
      }
      fermerSaisie();
      rafraichir();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Note non enregistrée', texte: (err as Error).message });
    } finally {
      envoi.current = false;
    }
  };
  // Chaque geste est un lot séparé : « Rétablir » le défait, sans rien perdre.
  const agir = async (promesse: Promise<{ lotId?: string } | unknown>, titre: string, lotRetire?: string) => {
    const r = (await promesse) as { lotId?: string } | undefined;
    const defaire = lotRetire ? () => api.retablirLot(lotRetire) : r?.lotId ? () => api.annulerLot(r.lotId!) : null;
    notifier({ type: 'ok', titre, ...(defaire ? { action: { libelle: 'Rétablir', faire: async () => { await defaire(); rafraichir(); } } } : {}) });
    rafraichir();
  };

  // Rendez-vous vidange arrivé, marqué fait : la vidange elle-même se note d'un toucher, au lieu d'aller la redire ailleurs.
  const faitNote = async (p: PenseBete) => {
    const jour = new Date().toLocaleDateString('sv-SE');
    const plat = p.texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const vidange = !!p.date && p.date <= jour && /\b(rdv|rendez[- ]vous|garage|garagiste|revision)\b/.test(plat) && /\b(vidange|revision)\b/.test(plat) && !/\b(plaquettes?|pneus?|freins?|ct|controle)\b/.test(plat);
    if (!vidange) return agir(api.penseBeteFait(vehiculeId, p.id), 'Note faite');
    await api.penseBeteFait(vehiculeId, p.id);
    notifier({ type: 'ok', titre: 'Rendez-vous fait', texte: 'La vidange a été faite ? Notez-la d’un toucher.', action: { libelle: 'Vidange faite aujourd’hui', faire: async () => {
      try { await api.entretienFait(vehiculeId, { type: 'vidange', date: jour }); notifier({ type: 'ok', titre: 'Vidange notée, aujourd’hui' }); }
      catch (err) { notifier({ type: 'danger', titre: 'Vidange non notée', texte: (err as Error).message }); }
      rafraichir();
    } } });
    rafraichir();
  };

  // Un rendez-vous passé depuis plus de deux semaines rejoint les notes terminées : il ne reste pas en tête des notes pendant des mois.
  const ilYa15j = new Date(Date.now() - 15 * 86_400_000).toLocaleDateString('sv-SE');
  const vieuxRdv = (p: PenseBete) => p.etat === 'passe' && !!p.date && p.date < ilYa15j;
  const ouverts = liste.filter((p) => p.etat !== 'fait' && !vieuxRdv(p));
  // Les plus récemment faites en haut.
  const termines = liste.filter((p) => p.etat === 'fait' || vieuxRdv(p)).sort((a, b) => (b.fait?.le ?? b.date ?? '').localeCompare(a.fait?.le ?? a.date ?? ''));
  const montres = tout ? ouverts : ouverts.slice(0, VISIBLES);
  return (
    <div className="carte carte-notes">
      <div className="carte-titre"><h2><NotebookPen size={16} /> Autres rappels</h2>{ouverts.some((p) => p.etat === 'du') && <span className="badge attention">{ouverts.filter((p) => p.etat === 'du').length} à faire maintenant</span>}</div>
      {ouverts.length === 0 && !saisie && <p className="muet petit" style={{ margin: '0 0 10px' }}>Liquide de refroidissement, courroie, un bruit à faire voir : notez-le ici, avec une date ou un kilométrage pour être prévenu.</p>}
      {ouverts.length > 0 && (
        <ul className="liste-pense-betes">
          {montres.map((p) => (
            <li key={p.id} className={p.etat === 'du' ? 'du' : ''}>
              <div style={{ minWidth: 0 }}>
                <div>{p.texte}</div>
                <div className="petit muet">{p.etat === 'du' && <span className="badge attention" style={{ marginRight: 6 }}>Échéance atteinte</span>}{sousTitre(p, kmEstime)}</div>
                {/* Sous le texte, pas à côté : la note garde toute la largeur. */}
                {(() => {
                  // Question restée sans réponse (bandeau fermé, page rechargée) : elle reste à portée, sur la note elle-même.
                  const prop = propositionDeNote(p.lotId);
                  return prop && prop.vehiculeId === vehiculeId ? <button className="bouton petit" style={{ marginTop: 6 }} title={prop.question} onClick={() => appliquerProposition(vehiculeId, prop, { notifier, rafraichir }, p.lotId)}><Check size={13} /> Mettre à jour le rappel</button> : null;
                })()}
              </div>
              <div className="ligne" style={{ gap: 4, flexShrink: 0 }}>
                {p.etat !== 'passe' && !dejaFait(p) && <button className="bouton petit" aria-label={`Fait : ${p.texte}`} onClick={() => faitNote(p)}><Check size={13} /> Fait</button>}
                <button className="bouton discret petit" title="Supprimer cette note" aria-label={`Supprimer « ${p.texte} »`} onClick={() => agir(api.annulerLot(p.lotId), 'Note supprimée', p.lotId)}><Trash2 size={13} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ouverts.length > VISIBLES && <button className="bouton discret petit" style={{ marginTop: 6 }} aria-expanded={tout} onClick={() => setTout((t) => !t)}>{tout ? 'Moins de notes' : `Voir les ${ouverts.length} notes`}</button>}
      {saisie ? (
        <form className="form-pense-bete" style={{ marginTop: ouverts.length ? 12 : 0 }} onSubmit={ajouter}>
          <label className="champ-etiquete" style={{ flex: '2 1 220px' }}>Votre note
            {/* Plusieurs lignes : une note dictée se relit en entier avant d'être enregistrée. */}
            <textarea className="champ champ-note" autoFocus rows={3} value={texte} maxLength={LONGUEUR_NOTE} required placeholder="Ex. liquide de refroidissement en mars, bruit à l’avant en freinant" enterKeyHint="send"
              // Entrée envoie la note, comme dans une messagerie : une note n'a pas besoin de retour à la ligne.
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
              onChange={(e) => setTexte(e.target.value)} />
            {texte.length > LONGUEUR_NOTE - 60 && <span className="date-lisible">{LONGUEUR_NOTE - texte.length} caractères restants</span>}
          </label>
          {echeance ? (
            <>
              <label className="champ-etiquete" style={{ flex: '1 1 140px' }}>Me le rappeler le
                <input className="champ" type="date" lang="fr" value={date} onChange={(e) => setDate(e.target.value)} />
                {date && <span className="date-lisible">{dateLongue(date)}</span>}
              </label>
              <label className="champ-etiquete" style={{ flex: '1 1 120px' }}>Ou à (km)
                <input className="champ" inputMode="numeric" value={kmCible} placeholder="Ex. 100 000" onChange={(e) => setKmCible(e.target.value)} />
              </label>
            </>
          ) : (
            <button type="button" className="bouton discret petit" style={{ flex: '1 1 100%', justifyContent: 'flex-start' }} onClick={() => setEcheance(true)}>Me le rappeler à une date ou à un kilométrage</button>
          )}
          <div className="ligne" style={{ gap: 8, flex: '1 1 100%' }}>
            <button className="bouton primaire" type="submit" disabled={!texte.trim()}><Check size={15} /> Enregistrer</button>
            <button className="bouton discret" type="button" onClick={fermerSaisie}>Annuler</button>
          </div>
        </form>
      ) : (
        <button className="bouton bouton-ajout" style={{ marginTop: ouverts.length ? 10 : 0 }} onClick={() => setSaisie(true)}><Plus size={16} /> Ajouter un rappel</button>
      )}
      {ouverts.some((p) => p.etat !== 'passe') && !saisie && (
        <button className="bouton discret petit" style={{ marginTop: 8 }} onClick={() => setGarage(true)}><MessageSquareText size={14} aria-hidden="true" /> À dire au garage</button>
      )}
      {garage && <FeuilleGarage vehiculeId={vehiculeId} fermer={() => setGarage(false)} />}
      {termines.length > 0 && (
        <>
          <button className="bouton discret petit" style={{ marginTop: 8 }} aria-expanded={faits} onClick={() => setFaits((f) => !f)}>
            {(() => { const passes = termines.some((p) => !p.fait); return faits ? (passes ? 'Masquer les notes faites ou passées' : 'Masquer les notes faites') : termines.length > 1 ? `Voir les ${termines.length} notes ${passes ? 'faites ou passées' : 'faites'}` : passes ? 'Voir le rendez-vous passé' : 'Voir la note faite'; })()}
          </button>
          {faits && (
            <ul className="liste-pense-betes faits">
              {termines.map((p) => (
                <li key={p.id}>
                  {p.fait ? (
                    <>
                      <div style={{ minWidth: 0 }}><s>{p.texte}</s><div className="petit muet">Faite le {dateFr(p.fait.le)}</div></div>
                      <button className="bouton discret petit" onClick={() => agir(api.annulerLot(p.fait!.lotId), 'Remise à faire', p.fait!.lotId)}><Undo2 size={13} /> Remettre</button>
                    </>
                  ) : (
                    <>
                      <div style={{ minWidth: 0 }}>{p.texte}<div className="petit muet">Rendez-vous du {dateFr(p.date)}, passé</div></div>
                      <button className="bouton discret petit" title="Supprimer cette note" aria-label={`Supprimer « ${p.texte} »`} onClick={() => agir(api.annulerLot(p.lotId), 'Note supprimée', p.lotId)}><Trash2 size={13} /></button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
