import { useEffect, useState } from 'react';
import { DatabaseBackup, X } from 'lucide-react';
import '../essentiel.css';

const CLE_DEBUT = 'cockpit.debut';
const CLE_PLUS_TARD = 'cockpit.sauvegarde-plus-tard';
const CLE_DERNIERE = 'derniere-sauvegarde';
const JOUR = 86_400_000;
const lire = (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } };
const ecrire = (cle: string, v: string) => { try { localStorage.setItem(cle, v); } catch { /* stockage indisponible */ } };

/**
 * Faut-il rappeler la sauvegarde ? Jamais les trois premiers jours (on découvre), puis tant qu'aucune sauvegarde
 * n'a été faite depuis ce téléphone, ou si la dernière a plus de trois mois. « Plus tard » fait taire un mois.
 */
function sauvegardeARappeler(maintenant: number, debut: string | null, derniere: string | null, plusTard: string | null): boolean {
  if (!debut || maintenant - Date.parse(debut) < 3 * JOUR) return false;
  if (plusTard && maintenant - Date.parse(plusTard) < 30 * JOUR) return false;
  return !derniere || maintenant - Date.parse(derniere) > 90 * JOUR;
}

/**
 * Une ligne calme sur l'accueil de sa voiture : tout vit sur ce téléphone, une sauvegarde le met à l'abri.
 * Jamais bloquante, refusable d'un geste.
 */
export function RappelSauvegarde({ aller }: { aller: (page: string) => void }) {
  const [, maj] = useState(0);
  // Premier passage avec une voiture à soi : le compte des jours commence.
  useEffect(() => { if (!lire(CLE_DEBUT)) ecrire(CLE_DEBUT, new Date().toISOString()); }, []);
  const derniere = lire(CLE_DERNIERE);
  if (!sauvegardeARappeler(Date.now(), lire(CLE_DEBUT), derniere, lire(CLE_PLUS_TARD))) return null;
  return (
    <aside className="invite-installer" aria-label="Mettre mes données à l’abri">
      <DatabaseBackup size={20} aria-hidden="true" />
      <div className="invite-installer-texte">
        <strong>{derniere ? 'Votre sauvegarde a plus de trois mois' : 'Vos données ne sont que sur ce téléphone'}</strong>
        <span className="petit muet">Une sauvegarde permet de tout retrouver sur un autre téléphone.</span>
      </div>
      <button type="button" className="bouton primaire" onClick={() => aller('journal')}>Mettre à l’abri</button>
      <button type="button" className="bouton invite-installer-non" aria-label="Plus tard" onClick={() => { ecrire(CLE_PLUS_TARD, new Date().toISOString()); maj((n) => n + 1); }}><X size={18} aria-hidden="true" /></button>
    </aside>
  );
}
