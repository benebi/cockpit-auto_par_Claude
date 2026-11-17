/**
 * Formats français réutilisés. `toLocaleDateString('fr-FR', options)` recrée un formateur à chaque appel : sur un
 * téléphone lent, l'accueil et l'historique en appellent des dizaines par affichage (environ 20 ms perdues à
 * chaque ouverture de feuille, mesuré par e2e/rapidite.e2e.ts). Le résultat est identique.
 */
const caches = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();

export function formatDate(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const cle = `d${JSON.stringify(options)}`;
  let f = caches.get(cle) as Intl.DateTimeFormat | undefined;
  if (!f) caches.set(cle, f = new Intl.DateTimeFormat('fr-FR', options));
  return f;
}

export function formatNombre(options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const cle = `n${JSON.stringify(options)}`;
  let f = caches.get(cle) as Intl.NumberFormat | undefined;
  if (!f) caches.set(cle, f = new Intl.NumberFormat('fr-FR', options));
  return f;
}
