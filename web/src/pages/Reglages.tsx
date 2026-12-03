import { useEffect, useState, type ReactNode } from 'react';
import { Bell, BellOff, BellRing, Car, ChevronDown, ChevronRight, DatabaseBackup, Droplets, FileStack, Inbox, LayoutGrid } from 'lucide-react';
import { api, LOCAL, type LigneEssentiel } from '../api';
import { ReglageVerrou } from '../composants/ReglageVerrou';
import { useApp } from '../contexte';
import { formatNombre } from '../formatsFr';
import { ReglageVidange } from '../composants/CarteEssentiel';
import { ecrirePrevenir, lirePrevenir, type ChoixPrevenir } from '../prevenir';
import { cheminReglagesTelephone, useEtatNotifications } from '../composants/EtatNotifications';

/** Application installée depuis un store : les rappels sont des notifications du téléphone, pas un fichier calendrier. */
const estInstallee = () => (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

const rythme = (r: NonNullable<LigneEssentiel['repere']>) => [
  r.km ? `${formatNombre().format(r.km)}\u00a0km` : '',
  r.mois ? (r.mois % 12 === 0 ? `${r.mois / 12}\u00a0an${r.mois > 12 ? 's' : ''}` : `${r.mois}\u00a0mois`) : '',
].filter(Boolean).join(' ou ');

const CASES: [keyof ChoixPrevenir, string][] = [['unMois', 'Un mois avant'], ['uneSemaine', 'Une semaine avant'], ['jourMeme', 'Le jour même']];

function Ligne({ icone, titre, sous, valeur, ...cible }: { icone: ReactNode; titre: string; sous?: string; valeur?: string } & ({ onClick: () => void } | { href: string })) {
  const corps = (
    <>
      <span className="ligne-liste-icone" aria-hidden="true">{icone}</span>
      <span className="ligne-liste-corps">
        <span className="ligne-liste-titre" style={{ display: 'block' }}>{titre}</span>
        {sous && <span className="ligne-liste-sous" style={{ display: 'block' }}>{sous}</span>}
      </span>
      {valeur && <span className="ligne-liste-valeur reglage-valeur">{valeur}</span>}
      <ChevronRight size={18} aria-hidden="true" className="muet" />
    </>
  );
  return <li>{'href' in cible ? <a className="ligne-liste" href={cible.href}>{corps}</a> : <button className="ligne-liste" onClick={cible.onClick}>{corps}</button>}</li>;
}

/**
 * Réglages (barre du bas) : ce qu'on règle une fois et qu'on oublie. Être prévenu, le rythme de la vidange, ses voitures,
 * la sauvegarde ; le reste de l'application sous « Plus de fonctions ». Parcours simplifié validé par Ben le 17/11/2026.
 */
export function PageReglages({ vehiculeId, voitures, attente, aller, plusDeFonctions, apparence }: {
  vehiculeId?: string; voitures: number; attente: number; aller: (page: string) => void; plusDeFonctions: () => void; apparence?: ReactNode;
}) {
  const { version } = useApp();
  const [vidange, setVidange] = useState<LigneEssentiel | null>(null);
  useEffect(() => {
    if (!vehiculeId) return;
    let perime = false;
    api.cockpit(vehiculeId).then((d) => { if (!perime) setVidange(d.essentiel?.lignes.find((l) => l.cle === 'vidange') ?? null); }).catch(() => undefined);
    return () => { perime = true; };
  }, [vehiculeId, version]);
  const installee = estInstallee();
  const notifications = useEtatNotifications();
  const [prevenir, setPrevenir] = useState<ChoixPrevenir>(lirePrevenir);
  const changer = (cle: keyof ChoixPrevenir, oui: boolean) => { const n = { ...prevenir, [cle]: oui }; setPrevenir(n); ecrirePrevenir(n); };
  return (
    <div className="pile reglages">
      <section className="carte" aria-labelledby="reglages-prevenir">
        <h2 id="reglages-prevenir" className="reglages-titre">Me prévenir</h2>
        <fieldset className="reglages-cases">
          <legend className="visuellement-cache">Quand me prévenir avant une échéance</legend>
          {CASES.map(([cle, libelle]) => (
            <label key={cle} className="reglages-case">
              <span>{libelle}</span>
              <input type="checkbox" checked={prevenir[cle]} onChange={(e) => changer(cle, e.target.checked)} />
            </label>
          ))}
        </fieldset>
        {/* Téléphone : l'état des notifications dit en clair, et de quoi les réactiver (refus, nouveau téléphone après restauration). */}
        {installee && notifications === 'actives' && <p className="reglages-etat ok"><BellRing size={16} aria-hidden="true" /> Notifications activées sur ce téléphone.</p>}
        {installee && notifications === 'bloquees' && <p className="reglages-etat attention" role="status"><BellOff size={16} aria-hidden="true" /> Le téléphone bloque les notifications. Autorisez-les : {cheminReglagesTelephone()}.</p>}
        {installee && notifications === 'a-activer' && <p className="reglages-etat attention" role="status"><BellOff size={16} aria-hidden="true" /> Les notifications ne sont pas activées sur ce téléphone.</p>}
        <ul className="liste-lignes">
          {vehiculeId && !(installee && (notifications === 'actives' || notifications === null)) && (
            <Ligne icone={<Bell size={18} />} href={`/api/vehicules/${vehiculeId}/agenda.ics`}
              titre={!installee ? 'Ajouter à mon calendrier' : notifications === 'bloquees' ? 'Réessayer' : 'Activer les notifications'}
              sous={installee ? 'Contrôle technique, vidange, plaquettes, pneus, vos autres rappels.' : 'Contrôle technique, vidange, freins, pneus.'} />
          )}
        </ul>
      </section>

      {vehiculeId && (
        <section className="carte" aria-labelledby="reglages-vidange">
          <h2 id="reglages-vidange" className="reglages-titre">Vidange</h2>
          <details className="repli reglages-repli">
            <summary>
              <span className="ligne-liste-icone" aria-hidden="true"><Droplets size={18} /></span>
              <span className="ligne-liste-corps">
                <span className="ligne-liste-titre" style={{ display: 'block' }}>{vidange?.repere ? `Tous les ${rythme(vidange.repere)}` : 'Rythme du rappel'}</span>
                <span className="ligne-liste-sous" style={{ display: 'block' }}>{vidange?.repere?.personnel ? 'Votre réglage. Touchez pour le changer.' : 'Repère général. Touchez pour le changer.'}</span>
              </span>
              <ChevronDown size={18} aria-hidden="true" className="muet" />
            </summary>
            <ReglageVidange vehiculeId={vehiculeId} />
          </details>
        </section>
      )}

      <section className="carte" aria-labelledby="reglages-donnees">
        <h2 id="reglages-donnees" className="reglages-titre">Mes données</h2>
        <ul className="liste-lignes">
          <Ligne icone={<Car size={18} />} onClick={() => aller('garage')} titre="Mes voitures" valeur={String(voitures)} />
          {attente > 0 && <Ligne icone={<Inbox size={18} />} onClick={() => aller('validation')} titre="À valider" sous="Ce qui a été lu attend votre « Oui »." valeur={String(attente)} />}
          <Ligne icone={<DatabaseBackup size={18} />} onClick={() => aller('journal')} titre="Sauvegarde" sous="Tout est sur ce téléphone : gardez-en une copie." />
          <Ligne icone={<FileStack size={18} />} onClick={() => window.dispatchEvent(new Event('cockpit:reprendre-historique'))} titre="Reprendre l’historique d’une autre appli" sous="Fichier CSV exporté de Drivvo, Fuelio ou Simply Auto." />
        </ul>
        {LOCAL && <ReglageVerrou />}
      </section>

      {apparence && (
        <section className="carte" aria-labelledby="reglages-affichage">
          <h2 id="reglages-affichage" className="reglages-titre">Affichage</h2>
          <div className="reglages-apparence">{apparence}</div>
        </section>
      )}

      <section className="carte" aria-labelledby="reglages-plus">
        <h2 id="reglages-plus" className="visuellement-cache">Plus de fonctions</h2>
        <ul className="liste-lignes">
          <Ligne icone={<LayoutGrid size={18} />} onClick={plusDeFonctions} titre="Plus de fonctions" sous="Historique, coûts, agenda, démarches, achat d’occasion…" />
        </ul>
      </section>
    </div>
  );
}
