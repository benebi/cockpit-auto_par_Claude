/*
 * Navigateur trop ancien (iPhone resté avant iOS 16.4, vieux Android) : l'application ne peut pas démarrer,
 * et sans ce contrôle l'écran resterait sur « Chargement… » sans explication. Écrit en JavaScript d'avant 2015
 * pour être compris de ces navigateurs ; chargé avant l'application (fichier à part : la CSP interdit les scripts en ligne).
 */
(function () {
  var compatible = true;
  try {
    new RegExp('(?<!a)b');
    compatible = typeof [].findLastIndex === 'function' && typeof structuredClone === 'function' && typeof indexedDB !== 'undefined';
  } catch (e) {
    compatible = false;
  }
  if (compatible) return;
  var racine = document.getElementById('racine');
  if (racine) racine.hidden = true;
  var message = document.createElement('div');
  message.setAttribute('role', 'alert');
  message.id = 'navigateur-ancien';
  message.style.cssText = 'font: 16px/1.5 system-ui, sans-serif; margin: 24px; max-width: 480px';
  var titre = document.createElement('h1');
  titre.style.cssText = 'font-size: 20px; margin: 0 0 12px';
  titre.textContent = 'Ce téléphone a besoin d’une mise à jour';
  var texte = document.createElement('p');
  texte.textContent = 'Cockpit automobile fonctionne sur iPhone à partir d’iOS 16.4 (Réglages, Général, Mise à jour logicielle) et sur Android avec un navigateur à jour. Rien n’a été enregistré sur cet appareil.';
  message.appendChild(titre);
  message.appendChild(texte);
  document.body.appendChild(message);
})();
