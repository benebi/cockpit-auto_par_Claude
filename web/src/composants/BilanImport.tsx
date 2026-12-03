import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, ChevronRight, Copy, FileQuestion, XCircle } from 'lucide-react';
import { api, type AssertionVue, type ResultatImport } from '../api';
import { useApp } from '../contexte';
import { libelleType, type SuiviImport } from '../importation';
import { ChoixTypeDocument } from './ChoixTypeDocument';
import { lisible } from './dates';
import { phraseDocument } from '../phrase-document';

/** Ce qu'on montre d'abord d'un document lu : l'essentiel, dans cet ordre, quatre lignes au plus. */
const ESSENTIEL = [
  'document.date', 'ct.date', 'ct.resultat', 'ct.rappel_constructeur', 'cout.facture', 'cout.devis', 'odometre.releve', 'energie.plein', 'atelier.nom',
  'assurance.assureur', 'assurance.fin', 'contravention.infraction', 'contravention.date_infraction', 'contravention.montant_forfaitaire',
  'stationnement.montant', 'stationnement.date_limite', 'vehicule.date_premiere_immatriculation', 'vehicule.energie', 'ct.date_limite_contre_visite',
];

function Essentiel({ lus }: { lus: AssertionVue[] }) {
  const rang = (a: AssertionVue) => { const i = ESSENTIEL.indexOf(a.predicat); return i < 0 ? 99 : i; };
  const vus = new Set<string>();
  const lignes = [...lus].sort((a, b) => rang(a) - rang(b)).filter((a) => rang(a) < 99 && !vus.has(a.predicat) && vus.add(a.predicat)).slice(0, 4);
  if (!lignes.length) return null;
  return (
    <dl className="bilan-essentiel">
      {lignes.map((a) => <div key={a.id}><dt>{a.libelle}</dt><dd>{a.valeur}</dd></div>)}
    </dl>
  );
}

type Etat = 'range' | 'a_voir' | 'floue' | 'inconnu' | 'connu' | 'echec' | 'ignore' | 'retire';
const MOTS: Record<Etat, string> = { range: 'Rangé', a_voir: 'À regarder', floue: 'Trop floue', inconnu: 'À classer', connu: 'Déjà connu', echec: 'Non importé', ignore: 'Format non lu', retire: 'Retiré' };

/**
 * Fin d'un import : un seul écran, un seul geste (« Terminé »). Ce qui a été lu est accepté d'office ;
 * corriger ou retirer reste possible mais n'est jamais demandé. Le détail technique est derrière chaque ligne.
 */
export function BilanImport({ suivis, retires, reclasses, reclasser, retirer, fermer, aller, nomVehicule }: {
  suivis: SuiviImport[];
  retires: Set<string>;
  reclasses: Record<string, ResultatImport | 'laisse'>;
  reclasser: (documentId: string, r: ResultatImport | null) => void;
  retirer: (documentIds: string[]) => Promise<void>;
  fermer: () => void;
  aller: (page: string) => void;
  nomVehicule: (id: string | null) => string | null;
}) {
  const { ouvrirDocument, version, rafraichir } = useApp();
  const lignes = suivis.map((s) => {
    const choix = s.resultat ? reclasses[s.resultat.documentId] : undefined;
    const r = choix && choix !== 'laisse' ? choix : s.resultat;
    const etat: Etat = s.etape === 'ignore' ? 'ignore' : !r ? 'echec' : retires.has(r.documentId) ? 'retire' : r.doublon ? 'connu' : r.photoIllisible ? 'floue'
      : r.type === 'inconnu' && !choix ? 'inconnu' : r.etat === 'applique' ? 'range' : r.type === 'inconnu' ? 'range' : 'a_voir';
    return { s, r, etat };
  });
  const nb = (e: Etat) => lignes.filter((l) => l.etat === e).length;
  const ranges = nb('range');
  // Une photo trop floue n'est pas « rangée » : elle compte parmi ce qui reste à regarder.
  const aVoir = nb('a_voir') + nb('inconnu') + nb('floue');
  const importes = lignes.filter((l) => l.r && !l.r.doublon && l.etat !== 'retire').map((l) => l.r!.documentId);
  const seul = lignes.length === 1 ? lignes[0]! : null;
  const vehicule = nomVehicule(lignes.find((l) => l.etat === 'range' && l.r?.vehiculeId)?.r?.vehiculeId ?? null);
  const toutBon = aVoir === 0 && nb('echec') === 0 && ranges > 0;

  // Un seul document rangé : ce qui a été lu tient en une phrase à confirmer d'un geste.
  const idSeul = seul?.etat === 'range' ? seul.r!.documentId : null;
  const [lus, setLus] = useState<AssertionVue[] | null>(null);
  // Ce qui a été déclaré à partir de cette facture (« Qu'est-ce qui a été fait ? ») part avec elle si on la retire.
  const lotComplement = useRef<string | null>(null);
  const idLu = useRef<string | null>(null);
  useEffect(() => {
    // Même document relu après un complément (kilométrage ajouté) : l'écran ne se vide pas le temps de la relecture.
    if (idLu.current !== idSeul) setLus(null);
    idLu.current = idSeul;
    // Une étiquette d'atelier n'est jamais appliquée d'office : ses lectures proposées font la phrase, et « Oui, c'est ça » les confirme.
    // De même pour un papier dont rien n'a été retenu d'office (facture en allemand, en francs suisses, en miles) :
    // la phrase se fait sur ce qui est proposé, au lieu d'un « Rien à valider » démenti par la page « À valider ».
    const etiquette = seul?.r?.type === 'etiquette_entretien';
    if (idSeul) api.document(idSeul).then((d) => {
      const rienRetenu = !d.assertions.some((a) => a.active && !a.predicat.startsWith('vehicule.'));
      const proposees = etiquette || rienRetenu;
      setLus(d.assertions.filter((a) => a.active || (proposees && a.statut === 'proposee')));
    }).catch(() => setLus([]));
  }, [idSeul, version]);
  // Photo trop floue pour être lue : on le dit, et on propose de la reprendre plutôt que de laisser un document vide.
  const floue = seul?.etat === 'floue';
  const phrase = !floue && idSeul && lus ? phraseDocument(seul!.r!.type, lus) : null;
  // L'appareil photo s'ouvre dans le geste même : après une attente, Safari ignore l'ouverture du sélecteur.
  const reprendre = (evenement: 'cockpit:photographier' | 'cockpit:saisie') => {
    const id = seul!.r!.documentId;
    window.dispatchEvent(evenement === 'cockpit:saisie' ? new CustomEvent('cockpit:saisie', { detail: '' }) : new Event(evenement));
    fermer();
    void retirer([id]).catch(() => undefined);
  };

  const titre = seul
    ? seul.etat === 'range' ? `${libelleType(seul.r!.type)} : c’est rangé` : seul.etat === 'connu' ? 'Ce document est déjà rangé' : seul.etat === 'inconnu' ? 'Qu’est-ce que c’est ?'
      : seul.etat === 'a_voir' ? 'Un point à regarder' : seul.etat === 'retire' ? 'Document retiré' : seul.etat === 'echec' ? 'Non importé' : 'Format non lu'
    : toutBon ? `${ranges} documents rangés` : `${ranges} rangé${ranges > 1 ? 's' : ''}${aVoir ? `, ${aVoir} à regarder` : ''}${nb('echec') ? `, ${nb('echec')} non lu${nb('echec') > 1 ? 's' : ''}` : ''}`;
  const Icone = toutBon || seul?.etat === 'connu' ? CheckCircle2 : seul?.etat === 'inconnu' ? FileQuestion : AlertCircle;

  if (floue) {
    return (
      <div className="suite-doc bilan-import">
        <span className="suite-doc-icone"><AlertCircle size={34} /></span>
        <h2 id="titre-import">Photo trop floue</h2>
        <p className="suite-doc-texte" style={{ fontSize: '0.9375rem' }}>Je n’ai pas pu la lire. Reprenez-la de plus près, bien à plat, avec de la lumière.</p>
        <div className="suite-doc-actions">
          <button type="button" className="bouton primaire grand" onClick={() => void reprendre('cockpit:photographier')} data-focus-initial><Camera size={18} /> Reprendre la photo</button>
          <button type="button" className="bouton grand" onClick={() => void reprendre('cockpit:saisie')}>Saisir à la main</button>
        </div>
        <div className="suite-doc-liens">
          <button type="button" className="lien petit second" onClick={fermer}>Garder cette photo quand même</button>
        </div>
      </div>
    );
  }

  return (
    <div className="suite-doc bilan-import">
      <span className={`suite-doc-icone ${toutBon || seul?.etat === 'connu' ? 'ok' : ''}`}><Icone size={34} /></span>
      {phrase ? (
        <>
          <p className="petit second bilan-type" style={{ margin: 0 }}>{libelleType(seul!.r!.type)}{vehicule ? ` · ${vehicule}` : ''}</p>
          <h2 id="titre-import" className="bilan-phrase">{phrase}</h2>
          <p className="suite-doc-texte" style={{ margin: 0 }}>C’est bien ça ?</p>
        </>
      ) : (
        <>
          <h2 id="titre-import">{titre}</h2>
          {toutBon && <p className="petit second" style={{ margin: 0 }}>{vehicule ? `Avec ${vehicule}. ` : ''}Rien à valider : corrigez seulement si quelque chose vous semble faux.</p>}
        </>
      )}

      {seul ? (
        <>
          {seul.etat === 'range' && !phrase && lus && <Essentiel lus={lus} />}
          {seul.etat === 'a_voir' && <p className="suite-doc-texte" style={{ fontSize: '0.9375rem' }}>{lisible(seul.r!.contradictions.join(' ') || seul.r!.explication)}</p>}
          {seul.etat === 'a_voir' && <p className="petit second" style={{ margin: 0 }}>Le document est gardé. Rien n’est bloqué : vous pourrez y revenir dans « À valider ».</p>}
          {(seul.etat === 'echec' || seul.etat === 'ignore') && <p className="petit second" style={{ margin: 0, overflowWrap: 'anywhere' }}>{seul.s.nom}</p>}
          {seul.etat === 'echec' && <p className="suite-doc-texte" style={{ fontSize: '0.9375rem' }}>{seul.s.erreur ?? 'La lecture n’a rien donné.'}</p>}
          {seul.etat === 'inconnu' && (
            <>
              <p className="petit second" style={{ margin: 0 }}>Je n’ai pas reconnu ce document. Dites-le d’un geste, il sera relu comme tel.</p>
              <ChoixTypeDocument documentId={seul.r!.documentId} choisi={(n) => reclasser(seul.r!.documentId, n)} />
            </>
          )}
        </>
      ) : (
        <ul className="bilan-lignes">
          {lignes.map(({ s, r, etat }) => (
            <li key={s.id}>
              <button type="button" className="bilan-ligne" disabled={!r} onClick={() => r && ouvrirDocument(r.documentId)} aria-label={`${r ? libelleType(r.type) : s.nom} : ${MOTS[etat]}${r ? '. Voir le document' : ''}`}>
                <span className={`bilan-puce ${etat}`} aria-hidden="true">{etat === 'range' ? <CheckCircle2 size={18} /> : etat === 'connu' ? <Copy size={16} /> : etat === 'echec' || etat === 'ignore' || etat === 'retire' ? <XCircle size={18} /> : <AlertCircle size={18} />}</span>
                <span className="bilan-ligne-corps">
                  <strong>{r ? libelleType(r.type) : 'Fichier'}</strong>
                  <span className="petit muet">{s.nom}</span>
                  {etat === 'a_voir' && <span className="petit">{lisible(r!.contradictions.join(' ') || r!.explication)}</span>}
                  {etat === 'echec' && s.erreur && <span className="petit">{s.erreur}</span>}
                  {etat === 'floue' && <span className="petit">Photo trop floue : à reprendre de plus près.</span>}
                </span>
                <span className={`bilan-mot ${etat}`}>{MOTS[etat]}</span>
                {r && <ChevronRight size={16} aria-hidden="true" />}
              </button>
              {etat === 'inconnu' && <ChoixTypeDocument documentId={r!.documentId} choisi={(n) => reclasser(r!.documentId, n)} />}
            </li>
          ))}
        </ul>
      )}

      {phrase && seul?.r?.type === 'facture' && seul.r.vehiculeId && lus && <ComplementFacture key={seul.r.documentId} documentId={seul.r.documentId} vehiculeId={seul.r.vehiculeId} lus={lus} surLot={(l) => { lotComplement.current = l; }} />}
      <div className="suite-doc-actions">
        <button type="button" className="bouton primaire grand" onClick={async () => {
          const aConfirmer = phrase ? (lus ?? []).filter((x) => x.statut === 'proposee' && !x.active) : [];
          for (const x of aConfirmer) await api.confirmer(x.id).catch(() => undefined);
          if (aConfirmer.length) rafraichir();
          fermer();
        }} data-focus-initial>{phrase ? 'Oui, c’est ça' : 'Terminé'}</button>
        {phrase && <button type="button" className="bouton grand" onClick={() => ouvrirDocument(idSeul!)}>Corriger</button>}
      </div>
      <div className="suite-doc-liens">
        {/* Devis : sous chaque travail proposé, ce que disent les autres documents (fiche du document). */}
        {seul?.r?.type === 'devis' && seul.r.vehiculeId && <button type="button" className="lien" onClick={() => ouvrirDocument(seul.r!.documentId)}>Avant d’accepter ce devis : ce que disent vos documents</button>}
        {seul?.r && seul.etat === 'range' && !phrase && <button type="button" className="lien petit second" onClick={() => ouvrirDocument(seul.r!.documentId)}>Voir ou corriger ce qui a été lu</button>}
        {seul?.r && seul.etat === 'a_voir' && <button type="button" className="lien petit second" onClick={() => { fermer(); aller('validation'); }}>Regarder maintenant</button>}
        {seul?.r && !seul.r.doublon && seul.etat !== 'retire' && <button type="button" className="lien petit second" onClick={async () => { if (lotComplement.current) await api.annulerLot(lotComplement.current).catch(() => undefined); lotComplement.current = null; void retirer([seul.r!.documentId]); }}>Mauvais document ? Retirer</button>}
        {!seul && importes.length > 1 && <button type="button" className="lien petit second" onClick={() => void retirer(importes)}>Retirer tout cet import</button>}
      </div>
    </div>
  );
}

/**
 * Ce que la facture ne dit pas et qui change le rappel : le kilométrage du jour, ou ce qui a été fait.
 * Une seule question, facultative, sur place ; rien n'est deviné à la place de l'utilisateur.
 */
function ComplementFacture({ documentId, vehiculeId, lus, surLot }: { documentId: string; vehiculeId: string; lus: AssertionVue[]; surLot: (lotId: string | null) => void }) {
  const { rafraichir } = useApp();
  const date = lus.find((a) => a.predicat === 'document.date')?.dateEffet ?? null;
  const aKm = lus.some((a) => a.predicat === 'odometre.releve');
  const aOperation = lus.some((a) => a.predicat === 'operation.realisee');
  const kmLu = (lus.find((a) => a.predicat === 'odometre.releve')?.valeur ?? '').replace(/\D/g, '');
  const [km, setKm] = useState('');
  const [fait, setFait] = useState<{ message: string; lotId?: string } | null>(null);
  const [usure, setUsure] = useState<'plaquettes' | 'pneus' | null>(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  // Une voiture électrique n'a pas de ligne Vidange : on ne la propose pas pour la refuser ensuite.
  const [cles, setCles] = useState<string[] | null>(null);
  useEffect(() => {
    let vivant = true;
    void api.cockpit(vehiculeId).then((c) => { if (vivant) setCles(c.essentiel?.lignes.map((l) => l.cle) ?? []); }).catch(() => { if (vivant) setCles([]); });
    return () => { vivant = false; };
  }, [vehiculeId]);
  const d = new Date();
  const aujourdhui = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const agir = async (action: () => Promise<string | undefined>, message: string) => {
    setEnCours(true);
    setErreur('');
    try { const lotId = await action(); setFait({ message, ...(lotId ? { lotId } : {}) }); surLot(lotId ?? null); rafraichir(); } catch (e) { setErreur((e as Error).message); } finally { setEnCours(false); }
  };
  if (fait) {
    return (
      <p className="petit second" role="status" style={{ margin: 0 }}>
        {fait.message}
        {fait.lotId && <> <button type="button" className="lien petit" disabled={enCours} onClick={async () => { setEnCours(true); await api.annulerLot(fait.lotId!).catch(() => undefined); surLot(null); setFait(null); setUsure(null); setEnCours(false); rafraichir(); }}>Annuler</button></>}
      </p>
    );
  }
  // Date lue dans le futur (année mal lue) : rien à compléter tant qu'elle n'est pas corrigée.
  if (!date || date > aujourdhui || (aKm && aOperation) || cles === null) return null;
  const jour = date.split('-').reverse().join('/');
  const declarer = (type: 'vidange' | 'plaquettes' | 'pneus', nom: string, ou?: 'avant' | 'arriere' | 'tous') =>
    agir(async () => (await api.entretienFait(vehiculeId, { type, date, km: kmLu, ...(ou ? { ou } : {}) })).lotId, `${nom} : c’est noté au ${jour}.`);
  const choix = ([['vidange', 'Vidange'], ['plaquettes', 'Plaquettes'], ['pneus', 'Pneus']] as const).filter(([cle]) => cles.includes(cle));
  if (!aOperation && !choix.length) return null;
  return (
    <div className="complement-facture">
      {!aOperation ? (
        usure ? (
          <div role="group" aria-label="Lesquels ?">
            <p className="petit second" style={{ margin: '0 0 8px' }}>{usure === 'pneus' ? 'Quels pneus ont été changés ?' : 'Quelles plaquettes ont été changées ?'}</p>
            <div className="puces-choix" style={{ justifyContent: 'center' }}>
              {([['avant', 'Avant'], ['arriere', 'Arrière'], ['tous', usure === 'pneus' ? 'Les 4' : 'Avant et arrière']] as const).map(([ou, nom]) => (
                <button key={ou} type="button" className="puce-choix" disabled={enCours} onClick={() => void declarer(usure, `${usure === 'pneus' ? 'Pneus' : 'Plaquettes'} (${nom.toLowerCase()})`, ou)}>{nom}</button>
              ))}
            </div>
          </div>
        ) : (
          <div role="group" aria-label="Qu’est-ce qui a été fait ?">
            <p className="petit second" style={{ margin: '0 0 8px' }}>Qu’est-ce qui a été fait ? Je ne l’ai pas lu sur la facture.</p>
            <div className="puces-choix" style={{ justifyContent: 'center' }}>
              {choix.map(([type, nom]) => (
                <button key={type} type="button" className="puce-choix" disabled={enCours} onClick={() => (type === 'vidange' ? void declarer(type, nom) : setUsure(type))}>{nom}</button>
              ))}
            </div>
          </div>
        )
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (km) void agir(async () => { await api.completerKilometrage(documentId, km); return undefined; }, `Compteur noté : ${Number(km).toLocaleString('fr-FR')} km le ${jour}.`); }}>
          <label className="petit second" htmlFor="km-facture" style={{ display: 'block', marginBottom: 6 }}>Kilométrage non lu sur la facture. L’ajouter rend le rappel plus juste.</label>
          <div className="ligne" style={{ gap: 8, justifyContent: 'center' }}>
            <input id="km-facture" className="champ" style={{ maxWidth: 160 }} inputMode="numeric" placeholder="Ex. 88 120" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, '').slice(0, 7))} />
            <button type="submit" className="bouton" disabled={enCours || !km}>Ajouter</button>
          </div>
        </form>
      )}
      {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
    </div>
  );
}
