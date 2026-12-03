/**
 * Une note libre n'est pas toujours un symptôme : « ct ok », « vidange faite au printemps », « penser à laver la voiture »
 * ne sont pas à « signaler à un professionnel ». Seul ce qui décrit une anomalie (bruit, voyant, fuite, vibration…)
 * devient une action ; le reste demeure une simple note. Aucun diagnostic dans un cas comme dans l'autre.
 */
const ANOMALIE = /\b(bruits?|voyants?|fuites?|fuit|coule|gouttes?|taches?|vibr\w*|tremble\w*|odeurs?|sent|fume\w*|claqu\w*|grinc\w*|siffl\w*|couin\w*|cogn\w*|brout\w*|frott\w*|patin\w*|saccad\w*|a[- ]coups?|cale|demarr\w*|chauff\w*|surchauff\w*|perd|perte|tire|bizarre|anormal\w*|etrange|inquiet\w*|probleme|souci|panne|defaut|alerte|allume\w*|clignot\w*|dure?|mou|molle|spongieu\w*|craqu\w*|fissur\w*|impact|eclat|choc|bloqu\w*|coinc\w*|cass\w*|hs|marche (?:plus|pas|mal)|fonctionne (?:plus|pas|mal)|use\w*|usure|lisses?|deform\w*|hernie|crev\w*|degonfl\w*|a plat|decharg\w*|faible|rate\w*|trou|corrosion|rouille)\b/;

/** « crevé réparé », « bruit réglé » : l'anomalie est derrière, il n'y a rien à signaler. */
const REGLE = /\b(reparee?s?|reglee?s?|resolue?s?|plus de (?:bruit|voyant|fuite))\b/;

export function ressembleASymptome(texte: string): boolean {
  const t = texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  return ANOMALIE.test(t) && !REGLE.test(t);
}
