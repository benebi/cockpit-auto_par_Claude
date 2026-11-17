import { useEffect, useState, type ReactNode } from 'react';
import { Bell, Car, ChevronRight, DatabaseBackup, Droplets, Inbox, LayoutGrid } from 'lucide-react';
import { api, type LigneEssentiel } from '../api';
import { useApp } from '../contexte';
import { formatNombre } from '../formatsFr';

/** Application installée depuis un store : les rappels sont des notifications du téléphone, pas un fichier calendrier. */
const estInstallee = () => (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

const rythme = (r: NonNullable<LigneEssentiel['repere']>) => [
  r.km ? `${formatNombre().format(r.km)}\u00a0km` : '',
  r.mois ? (r.mois % 12 === 0 ? `${r.mois / 12}\u00a0an${r.mois > 12 ? 's' : ''}` : `${r.mois}\u00a0mois`) : '',
].filter(Boolean).join(' ou ');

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
  return (
    <div className="pile reglages">
      <section className="carte" aria-labelledby="reglages-prevenir">
        <h2 id="reglages-prevenir" className="reglages-titre">Me prévenir</h2>
        <ul className="liste-lignes">
          {vehiculeId && (
            <Ligne icone={<Bell size={18} />} href={`/api/vehicules/${vehiculeId}/agenda.ics`}
              titre={installee ? 'Notifications de ce téléphone' : 'Rappels dans mon calendrier'}
              sous="Contrôle technique, vidange, freins, pneus : 4 puis 2 semaines avant." />
          )}
          {vehiculeId && (
            <Ligne icone={<Droplets size={18} />} onClick={() => aller('cockpit')}
              titre={vidange?.repere ? `Vidange : tous les ${rythme(vidange.repere)}` : 'Vidange'}
              sous={vidange?.repere?.personnel ? 'Votre rythme. Il se change dans la ligne Vidange de l’accueil.' : 'Repère général. Il se change dans la ligne Vidange de l’accueil.'} />
          )}
        </ul>
      </section>

      <section className="carte" aria-labelledby="reglages-donnees">
        <h2 id="reglages-donnees" className="reglages-titre">Mes données</h2>
        <ul className="liste-lignes">
          <Ligne icone={<Car size={18} />} onClick={() => aller('garage')} titre="Mes voitures" valeur={String(voitures)} />
          {attente > 0 && <Ligne icone={<Inbox size={18} />} onClick={() => aller('validation')} titre="À valider" sous="Ce qui a été lu attend votre « Oui »." valeur={String(attente)} />}
          <Ligne icone={<DatabaseBackup size={18} />} onClick={() => aller('journal')} titre="Sauvegarde" sous="Tout est sur ce téléphone : gardez-en une copie." />
        </ul>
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
