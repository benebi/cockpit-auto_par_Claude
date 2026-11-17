import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Check, Loader2 } from 'lucide-react';
import { api, type TableauDeBord, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';
import { chiffresDits } from '../../../src/core/phraseEntretien.js';
import * as lecteur from '../local/lireCompteur';

/** La vraie lecture n'a pas de `LECTURE_FACTICE` : le bouton photo n'apparaît qu'avec elle. */
const lectureCompteurDisponible = !('LECTURE_FACTICE' in lecteur);
import { ecouterReleveCompteur } from '../releveCompteur';

const nom = (v: Vehicule) => [v.marque, v.modele].filter(Boolean).join(' ') || v.plaque || 'Voiture';

/**
 * Le compteur du jour, en un champ (ou une photo) : c'est lui qui rend justes les rappels en kilomètres.
 * La feuille charge elle-même la voiture : elle s'ouvre aussi bien depuis le cockpit que depuis le menu ou le raccourci de l'icône.
 */

/**
 * « 219 2OO » : la lettre O tapée pour un zéro est un zéro. Mais pas si le résultat casse les milliers (« 71 000o », le début de
 * « environ », ne devient pas 710 000) : alors rien n'est converti.
 */
function oPourZero(v: string): string | null {
  if (!/[oO]/.test(v) || !/^[\d\s.,oO\u202f\u00a0]+$/.test(v) || !/\d/.test(v)) return null;
  const r = v.replace(/[oO]/g, '0');
  const groupes = r.trim().split(/[\s.\u202f\u00a0]+/);
  return groupes.length > 1 && groupes.slice(1).some((g) => g.length !== 3) ? null : r;
}

export function FeuilleCompteur({ vehiculeId, voitures = [], fermer }: { vehiculeId: string; voitures?: Vehicule[]; fermer: () => void }) {
  const { rafraichir, notifier } = useApp();
  const [vid, setVid] = useState(vehiculeId);
  const [d, setD] = useState<TableauDeBord | null>(null);
  const [km, setKm] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [lecture, setLecture] = useState<'' | 'en-cours'>('');
  const [aide, setAide] = useState('');
  const [candidats, setCandidats] = useState<number[]>([]);
  // Compteur en miles : le chiffre lu (s'il l'a été), ou celui que vous tapez, se convertit d'un toucher.
  const [miles, setMiles] = useState<number | null>(null);
  // Valeur déjà confirmée après l'avertissement de bond : le second toucher l'enregistre.
  const [confirme, setConfirme] = useState<number | null>(null);
  const [enMiles, setEnMiles] = useState(false);
  const [erreur, setErreur] = useState('');
  const photo = useRef<HTMLInputElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const possedees = voitures.filter((v) => v.usage === 'possede');
  // Le dernier relevé des autres voitures du foyer : un chiffre tapé qui leur ressemble est sans doute le leur.
  const [autresKm, setAutresKm] = useState<{ id: string; km: number }[]>([]);
  useEffect(() => {
    if (possedees.length < 2) return;
    let perime = false;
    api.garage().then((g) => { if (!perime) setAutresKm(g.filter((v) => v.kilometrage).map((v) => ({ id: v.id, km: v.kilometrage!.km }))); }).catch(() => undefined);
    return () => { perime = true; };
  }, [possedees.length]);
  useEffect(() => {
    let perime = false;
    setD(null);
    api.cockpit(vid).then((r) => { if (!perime) setD(r); }).catch(() => undefined);
    return () => { perime = true; };
  }, [vid]);
  const k = d?.kilometrage;
  const dernier = k?.dernier ? { km: k.dernier.km, ageJours: k.dernier.ageJours, corrigeable: k.dernier.nature === 'declaration_utilisateur' ? k.releves.find((r) => r.km === k.dernier!.km && r.date === k.dernier!.date)?.assertionId ?? null : null } : null;
  // Le même compteur estimé que pour les rappels (rythme observé, dit, ou moyen depuis la mise en circulation).
  const estimation = d?.essentiel && !d.essentiel.kmSur && d.essentiel.kmPropose ? d.essentiel.kmPropose : k?.estimationAujourdhui ?? null;
  // Sept chiffres au plus : au-delà ce n'est pas un compteur, et rien ne doit en être gardé par morceaux.
  // « 112000,5 » : les dixièmes ne comptent pas, et ne doivent surtout pas devenir un chiffre de plus.
  // « 219 2OO » : la lettre O tapée pour un zéro (clavier en lettres) est un zéro, pas un chiffre qui disparaît.
  const kmTape = oPourZero(km.trim()) ?? km;
  const valeur = Number(kmTape.trim().replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '').slice(0, 7));
  // Faute de frappe sur le relevé précédent (86 000 pour 68 000, 187 pour 187 000) : on le corrige ici, sans chercher l'historique.
  // « 960 000 » tapé pour 96 000 : l'ancien relevé a un zéro de trop. Le remplacer est alors proposé, même s'il est dix fois plus grand.
  const zeroEnTrop = (n: number) => !!dernier && n >= 1000 && Math.abs(dernier.km / 10 - n) <= Math.max(1000, n * 0.05);
  const corriger = async () => {
    if (!dernier?.corrigeable || !valeur) return;
    setEnCours(true);
    try {
      const ancien = dernier.km;
      if (dernier.ageJours >= 1) {
        // Ancien relevé faux, d'un autre jour : il est écarté, et le bon chiffre est celui d'aujourd'hui (pas daté du jour de l'erreur,
        // sinon toutes les distances seraient fausses de ce qui a été roulé depuis).
        const ancienId = dernier.corrigeable;
        await api.ignorer(ancienId);
        const r = await api.noter(`${valeur} km`, vid);
        notifier({ type: 'ok', titre: 'Relevé corrigé', texte: `${valeur.toLocaleString('fr-FR')} km aujourd’hui ; l’ancien relevé de ${ancien.toLocaleString('fr-FR')} km est écarté.`, action: { libelle: 'Annuler', faire: async () => { if (r.lotId) await api.annulerLot(r.lotId); await api.confirmer(ancienId); rafraichir(); } } });
        fermer();
        rafraichir();
        return;
      }
      const nouvelle = await api.corriger(dernier.corrigeable, String(valeur));
      // Comme toute réponse : ce qui vient d'être changé se défait d'un toucher.
      notifier({ type: 'ok', titre: 'Relevé corrigé', texte: `${valeur.toLocaleString('fr-FR')} km à la place de ${ancien.toLocaleString('fr-FR')} km.`, ...(nouvelle?.id ? { action: { libelle: 'Annuler', faire: async () => { await api.corriger(nouvelle.id, String(ancien)); rafraichir(); } } } : {}) });
      fermer();
      rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };
  const enregistrer = async (e?: FormEvent, n = valeur) => {
    e?.preventDefault();
    if (!n) return;
    // Le même chiffre, le même jour : déjà noté. Rien n'est ajouté (sinon l'historique se remplit de doublons).
    if (dernier && n === dernier.km && dernier.ageJours === 0) {
      notifier({ type: 'info', titre: 'Déjà noté', texte: `${n.toLocaleString('fr-FR')} km est déjà votre relevé d’aujourd’hui.` });
      fermer();
      return;
    }
    if (dernier && n < dernier.km) {
      // Un compteur ne recule pas : dire pourquoi rien ne change, plutôt qu'un « mis à jour » sans effet.
      setErreur(zeroEnTrop(n) ? `Dix fois moins que votre dernier relevé (${dernier.km.toLocaleString('fr-FR')} km) : un chiffre oublié ? Si c’est l’ancien relevé qui a un zéro de trop, ${dernier.corrigeable ? 'remplacez-le ci-dessous' : 'retirez-le dans « Derniers ajouts », en bas de l’écran'}.` : `C’est moins que votre dernier relevé (${dernier.km.toLocaleString('fr-FR')} km). Vérifiez le chiffre.${dernier.corrigeable ? '' : ' Si c’est l’ancien relevé qui est faux, retirez-le dans « Derniers ajouts », en bas de l’écran.'}`);
      return;
    }
    // Un bond inhabituel (plus de 400 km par jour depuis le dernier relevé) : souvent le compteur d'une autre voiture, ou un chiffre en trop.
    // On le fait confirmer une fois, en nommant la voiture, plutôt que de l'enregistrer en silence.
    const jours = Math.max(1, dernier?.ageJours ?? 1);
    // Le chiffre ressemble au dernier relevé d'une autre voiture du foyer (à 3 % près) : on la nomme.
    const ressemble = possedees.length > 1 ? autresKm.find((a) => a.id !== vid && Math.abs(a.km - n) <= Math.max(1500, a.km * 0.03)) : undefined;
    const autreVoiture = ressemble ? possedees.find((v) => v.id === ressemble.id) : undefined;
    // « 148 460 » pour 144 860, trois jours après : 3 700 km en trois jours, c'est un chiffre inversé bien plus souvent qu'un voyage.
    // Au plus ce que l'appli estimait elle-même (votre rythme observé) : rien d'inhabituel, aucune question.
    const prevu = !!estimation && n <= estimation * 1.1 && (n - (dernier?.km ?? 0)) / jours <= 400;
    const bond = !prevu && !!dernier && n - dernier.km > 1500 && ((n - dernier.km) / jours > 400 || (n - dernier.km > 20000 && (n - dernier.km) / jours > 120));
    if (dernier && confirme !== n && (bond || (autreVoiture && n - dernier.km > 3000))) {
      const v = voitures.find((x) => x.id === vid);
      setConfirme(n);
      const ecart = `${(n - dernier.km).toLocaleString('fr-FR')} km de plus ${dernier.ageJours === 0 ? 'que le relevé d’aujourd’hui' : `en ${jours} jour${jours > 1 ? 's' : ''}`}${v && possedees.length > 1 ? ` pour ${nom(v)}` : ''}`;
      setErreur(autreVoiture
        ? `${ecart}. Ce chiffre est proche du compteur de ${nom(autreVoiture)} (${ressemble!.km.toLocaleString('fr-FR')} km) : n’est-ce pas le sien ? Changez de voiture ci-dessus, ou touchez à nouveau « Enregistrer ».`
        : `${ecart} : est-ce bien le compteur de cette voiture ? Vérifiez, puis touchez à nouveau « Enregistrer ».`);
      return;
    }
    setEnCours(true);
    setErreur('');
    try {
      const r = await api.noter(`${n} km`, vid);
      if (r.etat !== 'applique' || !r.nbAppliques) {
        // Chiffre refusé (il contredit un relevé connu) : rien n'est gardé, on le dit sur place.
        if (r.lotId) await api.annulerLot(r.lotId).catch(() => undefined);
        setErreur(r.explication.replace(/^Mis en attente : /, ''));
        setEnCours(false);
        return;
      }
      const autre = possedees.length > 1 ? possedees.find((v) => v.id === vid) : undefined;
      notifier({ type: 'ok', titre: 'Compteur mis à jour', texte: `${n.toLocaleString('fr-FR')} km aujourd’hui${autre ? ` pour ${nom(autre)}` : ''}.`, ...(r.lotId ? { action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId!); rafraichir(); } } } : {}) });
      fermer();
      rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };
    // Un chiffre plus petit que le dernier relevé passe en fin de liste (le dernier relevé peut lui-même être faux), jamais en tête.
  const plausibles = (c: number[]) => [...c.filter((n) => !dernier || n >= dernier.km), ...c.filter((n) => dernier && n < dernier.km)];
  // Photo du tableau de bord : le chiffre lu remplit le champ, rien n'est enregistré sans « Enregistrer ».
  const lirePhoto = async (fichier: File | undefined) => {
    if (!fichier) return;
    setLecture('en-cours'); setErreur(''); setAide(''); setCandidats([]); setMiles(null); setEnMiles(false); setKm('');
    try {
      // Une lecture qui n'aboutit pas (moteur bloqué, téléphone lent) ne laisse pas tourner la roue sans fin : au bout d'une minute, on tape le chiffre.
      const l = await Promise.race([lecteur.lireCompteur(fichier, { precedent: dernier?.km ?? null }), new Promise<never>((_, refuser) => setTimeout(() => refuser(new Error('délai')), 60_000))]);
      if (l.unite === 'mi') {
        // Converti seulement sur demande : le chiffre lu reste visible, et la conversion se choisit d'un toucher.
        setAide(`${l.km !== null ? `Lu : ${l.km.toLocaleString('fr-FR')} miles. ` : ''}Ce compteur semble être en miles.${l.km !== null ? '' : ' Tapez le chiffre affiché, puis convertissez-le, ou tapez directement des kilomètres.'}`);
        setEnMiles(true);
        if (l.km !== null) setMiles(l.km);
      } else if (l.km !== null && dernier && l.km < dernier.km) setAide(`Lu : ${l.km.toLocaleString('fr-FR')}, moins que votre dernier relevé : sans doute le compteur journalier. Affichez le total et reprenez la photo, ou tapez-le.`);
      else if (l.km !== null) { setKm(l.km.toLocaleString('fr-FR')); setAide(`Lu sur la photo : ${l.km.toLocaleString('fr-FR')} km. Vérifiez, puis enregistrez.`); }
      else if (plausibles(l.candidats).length) { setCandidats(plausibles(l.candidats).slice(0, 3)); setAide(plausibles(l.candidats).length === 1 ? 'Est-ce bien le compteur total ? Touchez-le pour le reprendre.' : 'Lequel est le compteur total ?'); }
      else setAide(l.raison === 'journalier_seul' ? 'C’est le compteur journalier : affichez le total (kilométrage complet) et reprenez la photo, ou tapez-le.' : l.raison === 'flou' ? 'Photo floue : reprenez-la de plus près, ou tapez le chiffre.' : 'Aucun kilométrage lu : tapez-le ci-dessous.');
    } catch {
      setAide('La photo n’a pas pu être lue : tapez le chiffre ci-dessous.');
    } finally {
      setLecture('');
      if (photo.current) photo.current.value = '';
    }
  };
  return (
    <Feuille titre="Relever le compteur" fermer={fermer}>
      {possedees.length > 1 && (
        <div className="essentiel-quand-vite" role="group" aria-label="Quelle voiture">
          {possedees.map((v) => (
            <button key={v.id} type="button" className="puce-choix" aria-pressed={v.id === vid} disabled={enCours} onClick={() => { setVid(v.id); setConfirme(null); setErreur(''); setAide(''); setCandidats([]); champ.current?.focus(); }}>{nom(v)}</button>
          ))}
        </div>
      )}
      <p className="second feuille-aide">
        {!d ? 'Chargement…' : dernier ? `Dernier relevé : ${dernier.km.toLocaleString('fr-FR')} km, ${dernier.ageJours === 0 ? 'aujourd’hui' : `il y a ${dernier.ageJours} jour${dernier.ageJours > 1 ? 's' : ''}`}.` : 'Aucun relevé pour l’instant.'}
      </p>
      <form className="feuille-formulaire" onSubmit={enregistrer}>
        {lectureCompteurDisponible && (
          <>
            <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void lirePhoto(e.target.files?.[0])} />
            <button type="button" className="bouton feuille-bouton" disabled={enCours || lecture !== ''} onClick={() => photo.current?.click()}>
              {lecture ? <Loader2 size={18} className="tourne" /> : <Camera size={18} />} {lecture ? 'Lecture de la photo…' : 'Photographier le compteur'}
            </button>
          </>
        )}
        {aide && <p className="petit" role="status">{aide}</p>}
        {enMiles && (miles ?? valeur) > 0 && (
          <div className="essentiel-quand-vite" role="group" aria-label="Conversion des miles">
            <button type="button" className="puce-choix" onClick={() => { const m = miles ?? valeur; const c = Math.round(m * 1.609344); setKm(c.toLocaleString('fr-FR')); setEnMiles(false); setMiles(null); setAide(`${m.toLocaleString('fr-FR')} miles font ${c.toLocaleString('fr-FR')} km. Vérifiez, puis enregistrez.`); }}>Convertir {(miles ?? valeur).toLocaleString('fr-FR')} miles : ≈ {Math.round((miles ?? valeur) * 1.609344).toLocaleString('fr-FR')} km</button>
          </div>
        )}
        {candidats.length > 0 && (
          <div className="essentiel-quand-vite" role="group" aria-label="Chiffres lus sur la photo">
            {candidats.map((c) => <button key={c} type="button" className="puce-choix" aria-pressed={valeur === c} onClick={() => { setKm(c.toLocaleString('fr-FR')); setAide('Vérifiez, puis enregistrez.'); }}>{c.toLocaleString('fr-FR')} km</button>)}
          </div>
        )}
        <label className="champ-etiquete">Kilométrage affiché aujourd’hui
          <input ref={champ} className="champ" inputMode="numeric" enterKeyHint="done" autoFocus={!lectureCompteurDisponible} data-focus-initial="" value={km} placeholder={estimation ? `Environ ${(Math.round(estimation / 100) * 100).toLocaleString('fr-FR')} ?` : dernier ? `Plus de ${dernier.km.toLocaleString('fr-FR')}` : 'Le chiffre du compteur'} onChange={(e) => {
            // Des lettres tapées ici (« vidange faite hier ») : elles ne disparaissent pas sans un mot, on dit où les écrire.
            // « soixante-quatre mille » (dicté ou tapé) : lu en chiffres, comme dans une note.
            // « 148 2OO » : la lettre O tapée pour un zéro devient un zéro dès la frappe, au lieu de disparaître (« 1 482 »).
            // « 61k », « 84,2k » : des milliers (61 000, 84 200), jamais 61 km.
            const milliers = /^\s*(\d{1,4})(?:[.,](\d{1,3}))?\s*k\s*$/i.exec(e.target.value);
            const tape = milliers ? String(Number(milliers[1]) * 1000 + Number((milliers[2] ?? '').padEnd(3, '0') || 0))
              : oPourZero(e.target.value) ?? e.target.value;
            const dit = /[a-zà-ÿ]{2,}/i.test(tape) ? chiffresDits(tape).replace(/\s*(?:km|kilom[eè]tres?)\s*$/i, '').trim() : tape;
            const valeurDite = /^\d[\d\s\u202f\u00a0]*$/.test(dit) ? dit : tape;
            const lettres = /[a-zà-ÿ]{2,}/i.test(valeurDite);
            const brut = valeurDite.replace(/[^\d.,\s]/g, '').slice(0, 10);
            // Les milliers espacés pendant la frappe : « 256 000 » se relit d'un coup d'œil, « 2560000 » non.
            // Un nombre écrit en lettres, en cours de frappe (« quarante mi… ») : les lettres restent, elles seront lues une fois le nombre complet.
            const enLettres = lettres && /^[a-zà-ÿ\s-]+$/i.test(valeurDite.trim());
            setKm(enLettres ? valeurDite.slice(0, 40) : /^[\d\s\u202f\u00a0]+$/.test(brut) && brut.replace(/\D/g, '').length > 3 ? Number(brut.replace(/\D/g, '')).toLocaleString('fr-FR') : brut);
            setErreur(enLettres ? '' : lettres ? 'Ici, seulement le chiffre du compteur. Pour un entretien ou une remarque, écrivez-le dans les notes.' : '');
          }} />
        </label>
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
        {erreur && dernier?.corrigeable && (valeur >= dernier.km / 2 || zeroEnTrop(valeur)) && confirme !== valeur && (
          <button type="button" className="bouton" disabled={enCours} onClick={() => void corriger()}>Le compteur affiche bien {valeur.toLocaleString('fr-FR')} km : remplacer l’ancien relevé de {dernier.km.toLocaleString('fr-FR')} km</button>
        )}
        <button className="bouton primaire feuille-bouton" type="submit" disabled={enCours || !valeur || !d}>
          {enCours ? <Loader2 size={18} className="tourne" /> : <Check size={18} />} Enregistrer
        </button>
      </form>
    </Feuille>
  );
}

/**
 * Posée une fois dans l'application : ouvre la feuille à la demande (menu, tuile) ou par le raccourci de l'icône « #/compteur ».
 */
export function HoteReleveCompteur({ vehiculeId, voitures }: { vehiculeId: string | null; voitures: Vehicule[] | null }) {
  const { notifier } = useApp();
  const [pour, setPour] = useState<string | null>(null);
  useEffect(() => {
    const surHash = () => {
      if (!/^#\/?compteur\b/.test(window.location.hash)) return;
      history.replaceState(null, '', '#/cockpit');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      setPour('');
    };
    surHash();
    window.addEventListener('hashchange', surHash);
    return () => window.removeEventListener('hashchange', surHash);
  }, []);
  useEffect(() => ecouterReleveCompteur((id) => setPour(id ?? '')), []);
  const id = pour === null ? null : pour || vehiculeId;
  // Demandé sans voiture (raccourci de l'icône au premier lancement) : le dire, plutôt que rien.
  useEffect(() => {
    if (pour !== null && !id && voitures !== null && voitures.filter((v) => v.usage === 'possede').length === 0) { notifier({ type: 'info', titre: 'Ajoutez d’abord votre voiture', texte: 'Le compteur se relève ensuite d’un toucher, depuis l’accueil.' }); setPour(null); }
  }, [pour, id, voitures, notifier]);
  if (!id) return null;
  return <FeuilleCompteur key={id} vehiculeId={id} voitures={voitures ?? []} fermer={() => setPour(null)} />;
}
