import { useEffect, useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import { activerVerrou, ajouterBiometrie, biometrieDisponible, codeValide, desactiverVerrou, lireVerrou, retirerBiometrie, verifierCode } from '../verrou';
import { EVENEMENT_VERROU } from './GardeVerrou';

const prevenir = () => window.dispatchEvent(new Event(EVENEMENT_VERROU));
const chiffres = (v: string) => v.replace(/\D/g, '').slice(0, 4);

function ChampCode({ id, libelle, valeur, changer }: { id: string; libelle: string; valeur: string; changer: (v: string) => void }) {
  return (
    <label className="verrou-champ" htmlFor={id}>
      <span>{libelle}</span>
      <input id={id} className="verrou-code" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={4}
        value={valeur} onChange={(e) => changer(chiffres(e.target.value))} />
    </label>
  );
}

/** Réglages, « Verrouiller l'appli » : facultatif, code à 4 chiffres, empreinte ou visage si le téléphone le permet. */
export function ReglageVerrou() {
  const [reglage, setReglage] = useState(lireVerrou);
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [capteur, setCapteur] = useState(false);
  useEffect(() => { void biometrieDisponible().then(setCapteur); }, []);
  const relire = (m: string) => { setReglage(lireVerrou()); setCode(''); setConfirmation(''); setMessage(m); prevenir(); };

  const activer = async () => {
    if (!codeValide(code)) return setMessage('Choisissez un code de 4 chiffres.');
    if (code !== confirmation) return setMessage('Les deux codes ne sont pas les mêmes.');
    await activerVerrou(code);
    relire('Verrou activé. L’appli demandera ce code à l’ouverture.');
  };
  const retirer = async () => {
    const r = await verifierCode(code);
    if (r !== 'ok') { setCode(''); return setMessage(r === 'attendre' ? 'Trop d’essais. Patientez un instant.' : 'Code incorrect.'); }
    desactiverVerrou();
    relire('Verrou retiré.');
  };
  const basculerEmpreinte = async (oui: boolean) => {
    if (oui) { if (!(await ajouterBiometrie())) return setMessage('Le téléphone n’a pas enregistré l’empreinte. Le code reste valable.'); }
    else retirerBiometrie();
    relire(oui ? 'Empreinte ou visage accepté à l’ouverture.' : '');
  };

  return (
    <details className="repli reglages-repli">
      <summary>
        <span className="ligne-liste-icone" aria-hidden="true"><Lock size={18} /></span>
        <span className="ligne-liste-corps">
          <span className="ligne-liste-titre" style={{ display: 'block' }}>{reglage ? 'Verrou activé' : 'Verrouiller l’appli'}</span>
          <span className="ligne-liste-sous" style={{ display: 'block' }}>{reglage ? 'Code demandé à l’ouverture.' : 'Facultatif : un code à l’ouverture.'}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="muet" />
      </summary>
      <div className="verrou-reglage">
        <p className="petit second">
          Le code reste sur ce téléphone. Il empêche d’ouvrir l’appli si quelqu’un a votre téléphone en main ; il ne chiffre pas
          vos données. Pour une copie protégée, utilisez la sauvegarde avec mot de passe.
        </p>
        {!reglage ? (
          <form onSubmit={(e) => { e.preventDefault(); void activer(); }}>
            <p className="reglages-etat attention" id="verrou-avertissement">
              Retenez bien ce code : s’il est oublié, il faudra effacer les données de l’appli, donc tous vos documents.
              Faites d’abord une sauvegarde avec mot de passe.
            </p>
            <ChampCode id="verrou-nouveau" libelle="Nouveau code (4 chiffres)" valeur={code} changer={setCode} />
            <ChampCode id="verrou-confirmer" libelle="Le même code, encore une fois" valeur={confirmation} changer={setConfirmation} />
            <button className="bouton primaire" type="submit">Activer le verrou</button>
          </form>
        ) : (
          <>
            {capteur && (
              <label className="reglages-case">
                <span>Ouvrir aussi avec l’empreinte ou le visage</span>
                <input type="checkbox" checked={!!reglage.biometrie} onChange={(e) => void basculerEmpreinte(e.target.checked)} />
              </label>
            )}
            <form onSubmit={(e) => { e.preventDefault(); void retirer(); }}>
              <ChampCode id="verrou-actuel" libelle="Code actuel, pour retirer le verrou" valeur={code} changer={setCode} />
              <button className="bouton" type="submit">Retirer le verrou</button>
            </form>
          </>
        )}
        <p className="verrou-message" role="status">{message}</p>
      </div>
    </details>
  );
}
