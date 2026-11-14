import { useEffect, useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { installable, installer, refusee, refuser, surInstallation } from '../installation';
import { installee, IOS } from '../protection';
import '../essentiel.css';

/**
 * Proposée une fois, après le premier bénéfice (une échéance connue pour votre voiture) : une ligne discrète,
 * refusable d'un geste, jamais reproposée après un refus. Sur iPhone, Safari n'a pas de bouton d'installation :
 * on dit seulement où toucher.
 */
export function InviteInstaller() {
  const [, maj] = useState(0);
  const [aide, setAide] = useState(false);
  useEffect(() => surInstallation(() => maj((n) => n + 1)), []);
  if (installee() || refusee() || (!installable() && !IOS)) return null;
  return (
    <aside className="invite-installer" aria-label="Mettre l’application sur l’écran d’accueil">
      <Smartphone size={20} aria-hidden="true" />
      <div className="invite-installer-texte">
        <strong>Gardez vos échéances sous la main</strong>
        {aide
          ? <span className="petit">Dans Safari, touchez <Share size={14} aria-label="Partager" style={{ verticalAlign: '-2px' }} /> Partager, puis « Sur l’écran d’accueil ».</span>
          : <span className="petit muet">Mettez Cockpit sur l’écran d’accueil : il s’ouvre comme une appli.</span>}
      </div>
      {!aide && <button type="button" className="bouton primaire" onClick={() => (installable() ? void installer() : setAide(true))}>{installable() ? 'Installer' : 'Comment faire'}</button>}
      <button type="button" className="bouton invite-installer-non" aria-label="Non merci, ne plus proposer" onClick={refuser}><X size={18} aria-hidden="true" /></button>
    </aside>
  );
}
