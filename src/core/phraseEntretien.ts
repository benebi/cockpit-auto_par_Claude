/**
 * « vidange faite hier », « plaquettes av changées le 3 novembre à 95 000 km », « ct ok jusqu'au 12 mars 2027 »,
 * « vidange et ct faits lundi » : une phrase qui dit qu'un ou plusieurs des quatre entretiens essentiels sont faits
 * met à jour leur rappel, au lieu de rester une simple note.
 * Trois issues, jamais d'affirmation à tort :
 * - tout est dit sans ambiguïté, avec une date précise : c'est appliqué (et annulable) ;
 * - c'est très probablement cela, mais un point est flou (date approximative ou absente, « révision », « freins »,
 *   phrase sans verbe) : `doute` est vrai, rien n'est appliqué, l'application pose la question en un geste ;
 * - question, projet, négation, devis, mesure, montant, autre organe : rien n'est reconnu, la phrase reste une note.
 */

export interface PhraseEntretien {
  /** « ct-validite » : la phrase donne la date limite du contrôle technique (future), pas la date de la visite. */
  type: 'vidange' | 'ct' | 'plaquettes' | 'pneus' | 'ct-validite';
  /** Date dite dans la phrase ; null si elle n'en donne pas (on ne la devine pas). */
  date: string | null;
  /** Vrai si la date n'est dite qu'à peu près (« la semaine dernière », « en mars ») : à confirmer avant d'appliquer. */
  approx?: boolean;
  /** Kilométrage dit dans la phrase, en chiffres ; vide sinon. */
  km: string;
  ou: 'avant' | 'arriere' | 'tous';
}

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const jour = (aujourdhui: string, moins: number) => iso(new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - moins * 86_400_000));

function moisAvant(aujourdhui: string, n: number): string {
  const d = new Date(`${aujourdhui}T00:00:00Z`);
  const j = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  d.setUTCDate(Math.min(j, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return iso(d);
}

/** Jour et mois sans année : la dernière fois que cette date est passée. */
function sansAnnee(aujourdhui: string, j: number, m: number): string | null {
  const an = Number(aujourdhui.slice(0, 4));
  for (const a of [an, an - 1]) {
    const d = new Date(Date.UTC(a, m - 1, j));
    if (d.getUTCMonth() === m - 1 && iso(d) <= aujourdhui) return iso(d);
  }
  return null;
}

interface DateLue { date: string; approx: boolean }
const NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20 };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const RE_MOIS = MOIS.join('|');
const dernierJour = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

function lireDate(t: string, aujourdhui: string, courte = true): DateLue | null | 'invalide' {
  const precise = (date: string | null): DateLue | 'invalide' => (date ? { date, approx: false } : 'invalide');
  const environ = (date: string): DateLue => ({ date, approx: true });
  let m: RegExpMatchArray | null;
  // Entourée d'autres chiffres pointés (« 06.12.20.45.78 »), ce n'est pas une date mais un numéro de téléphone.
  if ((m = t.match(/(?<![\d./-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![./-]?\d)/))) {
    const a = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(Date.UTC(a, Number(m[2]) - 1, Number(m[1])));
    return precise(d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[1]) ? iso(d) : null);
  }
  if ((m = t.match(new RegExp(`\\b(\\d{1,2}|1er) (${RE_MOIS})(?: (\\d{4}))?\\b`)))) {
    const j = m[1] === '1er' ? 1 : Number(m[1]);
    const mois = MOIS.indexOf(m[2]!) + 1;
    if (m[3]) {
      const d = new Date(Date.UTC(Number(m[3]), mois - 1, j));
      return precise(d.getUTCMonth() === mois - 1 ? iso(d) : null);
    }
    const d = sansAnnee(aujourdhui, j, mois);
    // Dans une note, « le 20 décembre » dit en novembre parle du mois prochain, pas d'il y a onze mois : on ne date pas.
    if (!courte && d && d < moisAvant(aujourdhui, 6)) return null;
    // « le 20 novembre » écrit un 16 novembre : l'an dernier, ou une date à venir mal tournée ? Au-delà de neuf mois sans année, on demande.
    if (d && d < moisAvant(aujourdhui, 9)) return environ(d);
    return precise(d);
  }
  if (courte && (m = t.match(/\b(?:(le|du|au) )?(\d{1,2})\/(\d{1,2})\b/))) {
    // « le 3/11 » est une date ; « 3/4 » tout seul peut être un niveau ou une fraction : à confirmer.
    const d = sansAnnee(aujourdhui, Number(m[2]), Number(m[3]));
    return d && !m[1] ? environ(d) : precise(d);
  }
  if (/\bavant[- ]hier\b/.test(t)) return precise(jour(aujourdhui, 2));
  if (/\bhier\b/.test(t)) return precise(jour(aujourdhui, 1));
  if (/\b(aujourd ?hui|auj|ajd|ojd|aujd|ce jour|ce matin|cet apres[- ]midi|cet aprem|ce midi|ce soir|tout a l heure|a l instant)\b/.test(t)) return precise(aujourdhui);
  if ((m = t.match(new RegExp(`\\b(?:environ |a peu pres |vers )?(?:il y a|y a|ya|voila|ca fait) (?:environ |a peu pres )?(\\d{1,3}|${Object.keys(NOMBRES).join('|')}) (jours?|semaines?|mois|ans?|annees?)( et demie?)?\\b`)))) {
    const n = NOMBRES[m[1]!] ?? Number(m[1]);
    // « il y a 1 an et demi » : dix-huit mois, pas un an.
    if (m[3] && /^(an|annee)/.test(m[2]!)) return { date: moisAvant(aujourdhui, 12 * n + 6), approx: true };
    const flou = /environ|a peu pres/.test(m[0]!);
    const d = m[2]!.startsWith('jour') ? jour(aujourdhui, n) : m[2]!.startsWith('semaine') ? jour(aujourdhui, 7 * n) : moisAvant(aujourdhui, m[2] === 'mois' ? n : 12 * n);
    // « il y a 2 ans » ne dit pas le jour : à confirmer. « il y a 3 jours », « il y a 2 semaines » le disent assez.
    return { date: d, approx: flou || !/^(jour|semaine)/.test(m[2]!) };
  }
  // « lundi » : le dernier lundi passé, ou aujourd'hui si l'on est lundi (« plaquettes changées vendredi », écrit le vendredi soir) ; « lundi dernier » : celui de la semaine d'avant.
  if ((m = t.match(new RegExp(`\\b(${JOURS.join('|')})( dernier| passe)?\\b`)))) {
    const cible = JOURS.indexOf(m[1]!);
    const ecart = ((new Date(`${aujourdhui}T00:00:00Z`).getUTCDay() - cible + 7) % 7) || (m[2] ? 7 : 0);
    return precise(jour(aujourdhui, ecart));
  }
  // À peu près : la semaine dernière, le mois dernier, l'an dernier, « en mars », « début novembre ».
  if (/\b(la )?semaine (derniere|passee)\b/.test(t)) return environ(jour(aujourdhui, 7));
  if (/\ble mois (dernier|passe)\b/.test(t)) return environ(moisAvant(aujourdhui, 1));
  if (/\b(l an dernier|l annee (derniere|passee)|l an passe)\b/.test(t)) {
    // « l'année dernière en mars » : mars de l'an dernier, pas « il y a un an ».
    const mn = t.match(new RegExp(`\\b(?:en|debut|fin|mi) (${RE_MOIS})\\b`));
    if (mn) return environ(iso(new Date(Date.UTC(Number(aujourdhui.slice(0, 4)) - 1, MOIS.indexOf(mn[1]!), 15))));
    return environ(moisAvant(aujourdhui, 12));
  }
  if (courte && (m = t.match(new RegExp(`\\b(?:(debut|mi|fin|courant|en)[- ])?(${RE_MOIS})(?: (\\d{4}))?\\b`))) && (m[1] || m[3])) {
    const mois = MOIS.indexOf(m[2]!) + 1;
    const anCourant = Number(aujourdhui.slice(0, 4));
    const an = m[3] ? Number(m[3]) : `${anCourant}-${String(mois).padStart(2, '0')}` <= aujourdhui.slice(0, 7) ? anCourant : anCourant - 1;
    const j = m[1] === 'debut' ? 1 : m[1] === 'fin' ? dernierJour(an, mois) : 15;
    const d = iso(new Date(Date.UTC(an, mois - 1, j)));
    // Le mois en cours : jamais plus tard qu'aujourd'hui.
    return environ(d > aujourdhui && d.slice(0, 7) === aujourdhui.slice(0, 7) ? aujourdhui : d);
  }
  if (courte) {
    const auPlus = (d: string) => environ(d > aujourdhui ? aujourdhui : d);
    // Facture ancienne dite à peu près : « 12/2025 », « en 2023 », « fin 2025 », « cet été », « au printemps ».
    // « contrôle technique 03/2027 » : un mois à venir n'est pas la date d'un entretien fait (c'est celle de la vignette) ; jamais ramené à aujourd'hui.
    if ((m = t.match(/(?<![\d/.-])(0?[1-9]|1[0-2])\/(20\d{2})(?![\d/])/))) return `${m[2]}-${m[1]!.padStart(2, '0')}` > aujourdhui.slice(0, 7) ? 'invalide' : auPlus(`${m[2]}-${m[1]!.padStart(2, '0')}-15`);
    if ((m = t.match(/\b(en|debut|mi|fin|courant|vers)[- ](20\d{2})\b/))) {
      if (m[2]! > aujourdhui.slice(0, 4)) return 'invalide';
      return auPlus(`${m[2]}-${m[1] === 'debut' ? '01-15' : m[1] === 'fin' ? '12-15' : '07-01'}`);
    }
    // « au printemps 2024 » : la saison de l'année dite, pas celle de cette année.
    if ((m = t.match(/\b(printemps|ete|automne|hiver) (?:de |d )?(20\d{2})\b/))) {
      const jm = { printemps: '04-15', ete: '07-15', automne: '10-15', hiver: '01-15' }[m[1] as 'printemps']!;
      return `${m[2]}-${jm}` > aujourdhui ? (m[2]! > aujourdhui.slice(0, 4) ? 'invalide' : auPlus(`${m[2]}-${jm}`)) : auPlus(`${m[2]}-${jm}`);
    }
    // « pour l'hiver », « avant l'hiver », « d'ici l'été » : un projet, pas une saison passée.
    const SAISONS: [RegExp, string][] = [[/\b(?<!\b(?:pour|d ici|jusqu a|des|a partir de) )(?<!(?<!juste )\bavant )(au|ce|du) printemps\b|\bprintemps (dernier|passe)\b/, '04-15'], [/\b(?<!\b(?:pour|d ici|jusqu a|des|a partir de)(?: l)? )(?<!(?<!juste )\bavant(?: l)? )(cet|l|en|d) ete\b|\bete (dernier|passe)\b/, '07-15'], [/\b(?<!\b(?:pour|d ici|jusqu a|des|a partir de)(?: l)? )(?<!(?<!juste )\bavant(?: l)? )(cet|l|en|a l) automne\b|\bautomne (dernier|passe)\b/, '10-15'], [/\b(?<!\b(?:pour|d ici|jusqu a|des|a partir de)(?: l)? )(?<!(?<!juste )\bavant(?: l)? )(cet|l|en) hiver\b|\bhiver (dernier|passe)\b/, '01-15']];
    // « à refaire avant l'été » : une échéance à venir, pas la date de ce qui est dit. « changés juste avant l'été » : le mois d'avant.
    const avantSaison = /\bavant (?:l |le |cet )?(?:ete|printemps|automne|hiver)\b/.test(t);
    if (avantSaison && /\b(?:a (?:re)?faire|a changer|a prevoir|a revoir|prevoir|a surveiller|refaire)\b[^.]*\bavant (?:l |le |cet )?(?:ete|printemps|automne|hiver)\b/.test(t)) return null;
    for (const [re, jourMois] of SAISONS) {
      if (re.test(t.replace(/\bavant (?:l |le |cet )?(ete|printemps|automne|hiver)\b/, (_x, sa: string) => (sa === 'printemps' ? 'avant au printemps' : `avant l ${sa}`)))) {
        const an = Number(aujourdhui.slice(0, 4));
        const jm = avantSaison ? `${String(Number(jourMois.slice(0, 2)) - 1 || 12).padStart(2, '0')}-15` : jourMois;
        return environ(`${an}-${jm}` <= aujourdhui ? `${an}-${jm}` : `${an - 1}-${jm}`);
      }
    }
    // « il y a longtemps » : c'est du passé, mais sans date. Surtout ne pas proposer « aujourd'hui ».
    if (/\b(il y a|y a|ca fait|depuis) (tres |bien |bien trop |trop )?(longtemps|un moment|un bail|un certain temps|quelque temps|des annees|des mois|plusieurs (mois|annees|ans))\b|\b(autrefois|jadis|a l epoque)\b/.test(t)) return 'invalide';
  }
  return null;
}

/** Date limite à venir (« jusqu'au 12 mars 2027 », « avant le 12/03/2027 », « jusqu'en mars », « mars 2027 »). */
function lireDateFuture(t: string, aujourdhui: string): DateLue | null | 'invalide' {
  let m: RegExpMatchArray | null;
  if ((m = t.match(/(?<![\d./-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![./-]?\d)/))) {
    const a = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(Date.UTC(a, Number(m[2]) - 1, Number(m[1])));
    return d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[1]) ? { date: iso(d), approx: false } : 'invalide';
  }
  // « jusqu'au 12/2027 », comme sur la vignette : le mois et l'année, sans jour. Par prudence le 1er, à confirmer.
  if ((m = t.match(/(?<![\d./-])(\d{1,2})[/.-](20\d{2})(?![./-]?\d)/)) && Number(m[1]) >= 1 && Number(m[1]) <= 12) {
    return { date: `${m[2]}-${m[1]!.padStart(2, '0')}-01`, approx: true };
  }
  const prochain = (j: number, mois: number): string | null => {
    const an = Number(aujourdhui.slice(0, 4));
    for (const a of [an, an + 1]) {
      const d = new Date(Date.UTC(a, mois - 1, j));
      if (d.getUTCMonth() === mois - 1 && iso(d) >= aujourdhui) return iso(d);
    }
    return null;
  };
  if ((m = t.match(new RegExp(`\\b(\\d{1,2}|1er) (${RE_MOIS})(?: (\\d{4}))?\\b`)))) {
    const j = m[1] === '1er' ? 1 : Number(m[1]);
    const mois = MOIS.indexOf(m[2]!) + 1;
    if (!m[3]) { const d = prochain(j, mois); return d ? { date: d, approx: false } : 'invalide'; }
    const d = new Date(Date.UTC(Number(m[3]), mois - 1, j));
    return d.getUTCMonth() === mois - 1 ? { date: iso(d), approx: false } : 'invalide';
  }
  // Le mois seul : par prudence, le premier jour du mois (le rappel ne peut qu'être en avance), à confirmer.
  if ((m = t.match(new RegExp(`\\b(${RE_MOIS})(?: (\\d{4}))?\\b`)))) {
    const mois = MOIS.indexOf(m[1]!) + 1;
    const d = m[2] ? iso(new Date(Date.UTC(Number(m[2]), mois - 1, 1))) : prochain(dernierJour(Number(aujourdhui.slice(0, 4)), mois), mois)?.replace(/\d{2}$/, '01') ?? null;
    return d ? { date: d, approx: true } : 'invalide';
  }
  return null;
}

/**
 * La dictée vocale (« alors euh la vidange elle a été faite au mois de mai à 38000 kilomètres ») ramenée à la phrase écrite
 * (« la vidange faite en mai à 38000 km ») : les mots de remplissage s'effacent, les tournures parlées prennent leur forme courte.
 */
const oral = (t: string) => t
  .replace(/\barr\b\.?/g, 'arriere')
  .replace(/\b(?:euh+|heu+|hum+|bah|alors|donc|voila|hein|en fait|du coup|bon ben)\b/g, ' ')
  .replace(/\bau mois d(?:e |  ?)(?=[a-z])/g, 'en ')
  .replace(/\bau mois d (?=(?:avril|aout|octobre)\b)/g, 'en ')
  .replace(/\b(?:elle|il|ils|elles|ca|c|on) (?:a|ont|l a|les a|l ont|les ont) (?:ete )?(faite?s?|changee?s?|passee?s?|remplacee?s?)\b/g, '$1')
  .replace(/\b(?:a|ont) ete (faite?s?|changee?s?|passee?s?|remplacee?s?)\b/g, '$1')
  .replace(/\b(?:je|on|j) (?:l|les) ai (faite?s?|changee?s?|passee?s?|remplacee?s?)\b/g, '$1')
  // « ils ont dit que les plaquettes c'était bon encore » (le garage, à la révision) : un avis sur l'usure, dit simplement.
  .replace(/\b(?:ils|il|elle|on) (?:m |nous )?(?:ont|a) dit que (?:les )?(plaquettes?|pneus?) (?:c etait|c est|etaient|sont|etait) (?:encore )?(?:bon(?:ne)?s?|ok|correcte?s?)(?: encore)?\b/g, '$1 bonnes')
  .replace(/\b(plaquettes?|pneus?) (?:c etait|c est|etaient|etait) (?:encore )?(?:bon(?:ne)?s?|ok|correcte?s?)(?: encore)?\b/g, '$1 bonnes')
  // « la vidange c'était en mai » : faite en mai.
  .replace(/\b(vidange|ct|controle technique) (?:c etait|c est|ca a ete|elle etait|il etait)\b/g, '$1 faite')
  // Le détail du mécanicien (« vidange 5W30 + filtre huile ») ne change pas ce qui a été fait : la vidange.
  .replace(/\b\d{1,2} ?w ?-? ?\d{2}\b/g, ' ')
  .replace(/(?:\+|\bet\b|,)? ?(?:le |les )?filtres? (?:a |d )?huile\b/g, ' ')
  .replace(/\bkilometres?\b/g, 'km')
  .replace(/\bmillimetres?\b/g, 'mm')
  // « changé disques et plaquettes avant » : le verbe devant, comme à l'écrit « plaquettes avant changées ».
  .replace(/\b(change|changees?|remplace|remplacees?|fait changer|fait remplacer) (?:les )?(?:disques? et )?(plaquettes?|pneus?)( avant| arriere)?\b(?! avant[- ]hier| hier)/g, (_, _v: string, sujet: string, ou = '') => `${sujet}${ou} changees`)
  .replace(/\s+/g, ' ').trim();

/** Sans accents ni majuscules ; les fautes et abréviations courantes des quatre sujets sont ramenées à leur forme simple. */
const aplatir = (texte: string) => texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
const corriger = (t: string) => oral(t)
  // « 1 an et demi » : dix-huit mois, dit avant que « et » ne coupe la phrase en deux.
  .replace(/\b(\d{1,2}|un|deux|trois|quatre|cinq) (?:ans?|annees?) et demie?\b/g, (_x, n: string) => `${12 * ({ un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5 }[n] ?? Number(n)) + 6} mois`)
  // « il faut revenir pour les feux », « je dois y retourner pour les freins » après un contrôle : c'est une contre-visite, dite sans le mot.
  .replace(/\b(?:il )?(?:faut|faudra|dois|doit|devrai|devra)(?: y)? (?:revenir|repasser|retourner|y retourner|y repasser) pour\b/g, 'contre-visite pour')
  // Le style des SMS et courriels de garage : « à effectuer avant le », « réalisé le ».
  .replace(/\ba (?:effectuer|realiser)\b/g, 'a faire').replace(/\b(?:realisee?|effectue)\b/g, 'fait')
  // « j'ai fait changer l'huile aujourd'hui », « changé l'huile moteur » : une vidange faite, dite avec ses mots.
  .replace(/\b(?:j ai |on a |j )?(?:fait )?(?:changer|change|changee|vidanger) (?:l |de l )?huile(?: moteur)?\b/g, 'vidange faite')
  .replace(/\b(vidanges?|videnges?|vidnages?|vidages?|vidanje|vindange|vidang|vidange moteur|changement d huile|huile moteur changee?|huile changee?)\b/g, (x) => (/huile.*changee?$/.test(x) ? 'vidange faite' : 'vidange'))
  .replace(/\bc\.?t\.?(?= |$)|\bcontr?o?l?l?es? ?te(?:ch|hc|c)\w*\b/g, 'ct')
  .replace(/\bplaquet+es?\b|\bplaquetes?\b|\bplaqettes?\b|\bplakett?es?\b|\bplaquettes de freins?\b|\bplaquettes freins?\b/g, 'plaquettes')
  .replace(/\b(pneux?|pnues?|pneumatiques?|pneus)\b/g, 'pneus')
  // « je sais plus le kilométrage », « km inconnu » : seul le compteur manque, l'entretien est bien fait (pas une négation).
  .replace(/\b(?:je |j )?(?:ne |n )?(?:sais|connais|me souviens) (?:pas|plus)(?: trop| exactement)? (?:du |le |les |de )?(?:km|kms|kilometres?|kilometrage|compteur)\b|\b(?:km|kilometrage|compteur) (?:pas connu|inconnu|oublie)\b/g, ' ')
  // Mois abrégés, seulement là où ils ne peuvent être que des mois (« 3 nov », « fin sept », « en oct »).
  .replace(/\b(\d{1,2}|1er|debut|fin|mi|en) (janv|fevr?|avr|juil|sept|oct|nov|dec)\b\.?/g, (_, a: string, m: string) => `${a} ${({ janv: 'janvier', fev: 'fevrier', fevr: 'fevrier', avr: 'avril', juil: 'juillet', sept: 'septembre', oct: 'octobre', nov: 'novembre', dec: 'decembre' } as Record<string, string>)[m]}`)
  // « pneus av neufs janv » : le mois abrégé juste après ce qui a été fait.
  .replace(/\b(neufs?|neuves?|changes?|changees?|faite?s?|poses?|posees?|montes?) (janv|fevr?|avr|juil|sept|oct|nov|dec)\b\.?/g, (_, a: string, m: string) => `${a} en ${({ janv: 'janvier', fev: 'fevrier', fevr: 'fevrier', avr: 'avril', juil: 'juillet', sept: 'septembre', oct: 'octobre', nov: 'novembre', dec: 'decembre' } as Record<string, string>)[m]}`)
  // Dicté : « les pneus de devant », « ceux de derrière ».
  .replace(/\bde (devant|derriere)\b/g, (_, x: string) => (x === 'devant' ? 'avant' : 'arriere'))
  .replace(/\b(avant|av|avt) et (arriere|ar|arr)\b|\b(arriere|ar|arr) et (avant|av|avt)\b/g, 'avant arriere')
  .replace(/\bkms\b/g, 'km')
  .replace(/\bjusqua\b/g, 'jusqu a')
  .replace(/\bjusqu(?=au\b|en\b)/g, 'jusqu ')
  .replace(/\bcest\b/g, 'c est')
  // Tapé vite, au téléphone : « vidnage fé », « ct fé le 3 mars », « fait » abrégé.
  .replace(/\b(?:fe|fais|fet|fai)\b/g, 'faite')
  .replace(/\b(\d{2,3}) ?k\b(?! ?m)/g, '$1 000 km')
  .replace(/\b(avt|av)\b(?![- ]hier)/g, 'avant')
  .replace(/\b(arr|ar)\b/g, 'arriere');

/**
 * Date dite en toutes lettres dans une note (« le 3 novembre », « il y a 2 jours », « hier ») ; null si la phrase
 * n'en donne pas, si elle est impossible ou future, si elle n'est dite qu'à peu près, ou si, dite sans année, elle remonterait à plus de six mois. « 3/11 » sans année n'est pas lu ici : ce peut être autre chose qu'une date.
 */
export function dateDite(texte: string, aujourdhui: string): string | null {
  const d = lireDate(aplatir(texte), aujourdhui, false);
  return d === 'invalide' || d === null || d.approx || d.date > aujourdhui ? null : d.date;
}

/** Date dite dans une note, même au mois (« garage en mars ») : celle d'une mesure rapportée. Null si rien de passé n'est dit. */
export function dateMesureDite(texte: string, aujourdhui: string): { date: string; approx: boolean } | null {
  // « AV 4.5/4 » : deux mesures (un pneu à 4,5 mm, l'autre à 4), pas le 5 avril.
  const sansMesures = aplatir(texte).replace(/\d+[.,]\d+ ?\/ ?\d+(?:[.,]\d+)?|\d+ ?\/ ?\d+[.,]\d+|\d+(?:[.,]\d+)? ?\/ ?\d+(?:[.,]\d+)? ?mm\b/g, ' ');
  const d = lireDate(corriger(sansMesures), aujourdhui);
  return d === 'invalide' || d === null || d.date >= aujourdhui ? null : { date: d.date, approx: !!d.approx };
}

export interface PhrasesEntretien {
  entretiens: PhraseEntretien[];
  /** Vrai : très probablement cela, mais un point reste flou. Rien ne doit être appliqué sans un « oui ». */
  doute: boolean;
  /** Vrai : aucune date lue alors que la phrase contient autre chose (« au printan », « chez Midas en 2O24 ») : ne surtout pas proposer « aujourd'hui ». */
  dateIllisible?: boolean;
  /** « pneus avant hier » : avant-hier, ou l'essieu avant hier. La question le dit. */
  avantHier?: boolean;
  /** La date limite dite ne correspond pas à la date de la visite (deux ans moins un jour) : l'une des deux est fausse. */
  ecartCt?: { dite: string; attendue: string };
}

/** Validité d'un contrôle favorable : jusqu'à la veille du même jour, deux ans plus tard (service-public, F2878). */
function deuxAnsApres(visite: string): string {
  const [a, m, j] = visite.split('-').map(Number) as [number, number, number];
  const d = new Date(Date.UTC(a + 2, m - 1, j));
  // 29 février : pas de 29 deux ans plus tard, le jour glisse au 1er mars, la veille est le 28 février.
  if (d.getUTCMonth() !== m - 1) d.setUTCDate(1);
  return iso(new Date(d.getTime() - 86_400_000));
}

type Sujet = 'vidange' | 'ct' | 'plaquettes' | 'pneus';
const SUJETS: [Sujet, RegExp][] = [['vidange', /\bvidange\b/], ['ct', /\bct\b/], ['plaquettes', /\bplaquettes\b/], ['pneus', /\bpneus\b/]];
/** Sujets voisins : « révision » comprend le plus souvent la vidange, « freins » veut souvent dire plaquettes. À confirmer. */
const VOISINS: [Sujet, RegExp][] = [['vidange', /\b(revision|entretien annuel|entretien)\b/], ['plaquettes', /\bfreins\b/]];
const FAIT: Record<Sujet, RegExp> = {
  vidange: /\b(faite?s?|fais|effectuee?s?|realisee?s?|ok)\b/,
  ct: /\b(passee?|ok|faits?|fais|validee?|favorable|effectuee?|bon|accepte)\b/,
  plaquettes: /\b(changee?s?|changer|remplacee?s?|remplacer|neuves?|faite?s?|refaite?s?)\b/,
  pneus: /\b(changee?s?|changer|remplacee?s?|remplacer|neufs?)\b/,
};
const AUTRES_ORGANES = /\b(disques?|courroie|batterie|filtres?|embrayage|amortisseurs?|bougies?|essuie|ampoules?|clim\w*|liquide|geometrie|parallelisme)\b/;
/** Incertitude, ouï-dire, question tournée sans « ? », achat ou vérification, autre objet : la phrase ne dit pas que c'est fait. */
const PAS_SUR = /^si\b|\b(aucune?|ni|impossible|mal|moitie|presque|espere|failli|essaye\w*|tente\w*|allais|voulais|ko|echoue\w*|a repasser|a repeter|oubli\w*|ferai|feras?|ferons|feront|changera\w*|passera\w*|remplacera\w*|programmee?s?|acheter|achetee?s?|commander|commandee?s?|recue?s?|pense|crois|sais (?:plus|pas)(?! (?:trop |exactement )?(?:le |les |a combien de |combien de )?(?:km|kms|kilometres?|kilometrage|compteur))|normalement|aurai\w*|parait|soi[- ]disant|apparemment|surement|probablement|sans doute|a priori|en principe|est[- ]ce|quand|combien|pourquoi|comment|ai[- ]je|t[- ](?:il|elle|on)|dit|dire|disent|selon|d apres|vendeur|vendeuse|proprietaire|conseille\w*|recommande\w*|propose|veut|bouchon|boite|pont|verif\w*|controlee?s?|controle des|controle de)\b/;
/** Une autre voiture, un autre engin, quelqu'un d'autre : rien ne doit changer sur celle-ci. */
const AILLEURS = /\b(?:voiture|auto|vehicule|caisse|bagnole) (?:de|du|d|des)\b|\b(?:autre|ancienne|deuxieme|seconde|vieille) (?:voiture|auto|bagnole)\b|\b(moto|scooter|velo|tondeuse|remorque|camping|caravane|quad|tracteur|mobylette|trottinette|femme|mari|fils|fille|pere|mere|frere|soeur|voisine?|copain|copine|collegues?|parents|amie?|pote|sa|ses|son|leurs?)\b/;
const PAS_FAIT = /\?|\b(a faire|a prevoir|a changer|a remplacer|a refaire|a voir|a controler|prevoir|prevue?s?|reservee?s?|reserver|bientot|faut|faudra|faudrait|devis|rdv|rendez|pas|jamais|prochaine?s?|penser|rappel|demain|dans \d+|doi[ts]|devrai[ts]?|vais|va|usee?s?|bruit|voyant|contre[- ]visite|defavorable|refuse?|hiver|pneus? (?:d )?ete|permut|peut[- ]etre|je crois|non|annulee?s?|reportee?s?|ratee?s?|recalee?s?|echec|defaillances?|majeure?s?|critiques?|defauts?|perimee?s?|depassee?s?|expiree?s?|de date|loupee?s?|plus valable|\d+(?:[.,]\d+)? ?(?:mm|€|eur|euros?|bar|l))\b/;

/** Mots qui ne disent rien du moment : sujets, verbes, articles, endroits de la voiture. Ce qui reste d'une phrase sans date est peut-être une date mal écrite. */
const MOTS_NEUTRES = /\b(vidange|ct|plaquettes|pneus|freins|revision|entretien|annuel|faite?s?|fais|fait|effectuee?s?|realisee?s?|ok|passee?|validee?|favorable|bon|accepte|changee?s?|changer|remplacee?s?|remplacer|neufs?|neuves?|refaite?s?|montee?s?|posee?s?|avant|arriere|les|des|mes|est|sont|ete|ont|ai|j|la|le|l|a|de|du|et|on|nous|avons|tous|tout|quatre|deux|bien|enfin|deja|voiture|auto|sur|par|chez|garage|garagiste|moi|meme|nouveaux|nouvelles|jeu|train|filtre|huile|moteur|compteur|kilometres?|c|ca|y|mis|mise|hiver|saisons?|michelin|continental|bridgestone|pirelli|goodyear|dunlop|hankook|nokian|uniroyal|firestone|kleber|bfgoodrich|falken|toyo|yokohama|vredestein|barum|nexen|kumho|brembo|ferodo|bosch|textar|valeo|trw|ate|total|castrol|mobil|elf|motul|shell|norauto|feu vert|midas|speedy|euromaster|point s|carglass|roady|centre|auto|leclerc|carrefour)\b/g;

function lireKm(t: string): string {
  const sansDates = t.replace(/\b(il y a|y a|depuis|tous les|toutes les|dans) (\d[\d .]*) ?km\b/g, ' ').replace(/(?<![\d./-])\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?(?![./-]?\d)/g, ' ').replace(new RegExp(`\\b(\\d{1,2}|1er) (${RE_MOIS})( \\d{4})?\\b`, 'g'), ' ').replace(new RegExp(`\\b(${RE_MOIS}) \\d{4}\\b`, 'g'), ' ');
  const m = sansDates.match(/\b(\d{1,3}(?:[ .]\d{3})+|\d{3,7}) ?km\b/) ?? sansDates.match(/\ba (\d{1,3}(?: \d{3})+|\d{4,6})\b(?! ?(?:h|€|eur|mm|jours?|mois|ans?))/);
  // « vidange 131000 il y a 4 mois » : un nombre de cinq ou six chiffres tout seul est un kilométrage.
  const nu = m ? null : sansDates.replace(/\b(il y a|y a|ca fait) \d+/g, ' ').match(/(?<![\d/.,-])(\d{2,3} \d{3}|\d{5,6})(?![\d/.,-]| ?(?:€|eur|h\b))/);
  return m ? m[1]!.replace(/[ .]/g, '') : nu ? nu[1]!.replace(/ /g, '') : '';
}

/**
 * Lit une note et rend ce qu'elle dit de fait parmi vidange, contrôle technique, plaquettes et pneus.
 * Null si la phrase ne dit rien de tel, ou si un doute sérieux subsiste (voir l'en-tête).
 */
export function lirePhrasesEntretien(texteBrut: string, aujourdhui: string): PhrasesEntretien | null {
  // « plaquettes avant changées pour la contre-visite » : la raison du changement, pas un contrôle technique dit dans la phrase.
  const texte = /\b(plaquettes?|pneus?|vidange|freins?)\b/i.test(texteBrut) ? texteBrut.replace(/\s*\b(?:pour|avant|apres|après) (?:la |le |l['’] ?)?(?:contre[- ]?visite|ct|contr[ôo]le technique)\b/gi, '') : texteBrut;
  // « je crois bien », « il me semble » (fréquents à la dictée) : la phrase reste lue, mais rien ne s'applique sans un « oui ».
  const HESITE = /\b(?:je crois bien(?: que)?|je crois(?: que)?|il me semble(?: que)?|si je me souviens bien|si je me rappelle bien)\b/gi;
  if (HESITE.test(texte)) {
    const r = lirePhrasesEntretienStrict(texte.replace(HESITE, ' '), aujourdhui);
    // Seulement si la phrase dit quand : « je crois que la vidange est faite » ne devient pas « faite aujourd'hui ? ».
    return r && r.entretiens.every((e) => e.date) ? { ...r, doute: true } : null;
  }
  return lirePhrasesEntretienStrict(texte, aujourdhui) ?? lirePhrasesEnPartie(texte, aujourdhui);
}

/**
 * Une note dictée qui mêle ce qui est fait et ce qui ne l'est pas (« vidange faite hier, pneus avant neufs, et le garage dit que les disques
 * sont limite ») : les morceaux qui ne disent pas un entretien fait sont mis de côté, le reste est lu. Toujours proposé, jamais appliqué seul.
 */
function lirePhrasesEnPartie(texte: string, aujourdhui: string): PhrasesEntretien | null {
  // « vidange et filtres » : les filtres changés avec la vidange, pas un autre entretien.
  const t0 = texte.replace(/\b(vidange)\s+(?:et|\+|avec)\s+(?:les\s+|des\s+)?filtres?\b/gi, '$1');
  if (AILLEURS.test(corriger(aplatir(t0)))) return null;
  const morceaux = t0.split(/\s*(?:[,;:!]|\.(?=\s)|\bet\b|\bmais\b)\s*/i).map((x) => x.trim()).filter(Boolean);
  // « il a regardé les plaquettes, ça va » : un avis, pas un changement. Mis de côté (il est noté comme contrôle bon), le reste est lu.
  const AVIS_BON = /\b(?:regarde\w*|verifie\w*|controle\w*|vue?s?)\b.*\b(?:ca va|ok|bon(?:ne)?s?|nickel|ras)\b/;
  const bloque = (x: string) => { const a = corriger(aplatir(x)); return PAS_FAIT.test(a) || PAS_SUR.test(a) || AUTRES_ORGANES.test(a) || /€/.test(a) || (/\b(?:plaquettes?|pneus?|freins?)\b/.test(a) && AVIS_BON.test(a)); };
  // Seuls certains morceaux se mettent de côté sans changer le sens du reste : un autre organe (« les disques sont limite »),
  // un aparté (« ah j'avais oublié »), un avis sur un sujet (« les plaquettes, pas besoin de les changer »).
  // « ct passé hier, à repasser », « mais pas le filtre », « ct demain » : le morceau parle du reste, ou d'autre chose à venir. Rien n'est lu.
  const SUJET_PRINCIPAL = /\b(vidange|ct|controle technique|plaquettes?|pneus?|freins?)\b/;
  const ecartable = (x: string) => {
    const a = corriger(aplatir(x));
    if (/^(?:pas|ni|sans|sauf)\b/.test(a)) return false;
    if (!SUJET_PRINCIPAL.test(a)) return (AUTRES_ORGANES.test(a) && !/\b(?:pas|ni|sauf)\b/.test(a)) || /^(?:(?:ah|bon|alors|au fait|tiens|oh)(?: oui)? )?(?:j ?avais|j ai) oubli\w*$/.test(a);
    return /\b(?:pas besoin|rien a (?:changer|faire|signaler)|ok|bon(?:ne)?s?|nickel|ras|ca va)\b/.test(a) && !/\b(?:a changer|a faire|a prevoir|bientot|demain)\b/.test(a.replace(/\bpas besoin de (?:les? )?changer\b/, ''));
  };
  if (morceaux.some((x) => bloque(x) && !ecartable(x))) return null;
  const gardes = morceaux.filter((x) => !bloque(x));
  if (!gardes.length || (gardes.length === morceaux.length && t0 === texte)) return null;
  const r = lirePhrasesEntretienStrict(gardes.join(', '), aujourdhui);
  return r ? { ...r, doute: true } : null;
}

function lirePhrasesEntretienStrict(texte: string, aujourdhui: string): PhrasesEntretien | null {
  let t = corriger(aplatir(texte));
  if (t.length > 160) return null;
  // « sans contre-visite », « pas de contre-visite » : un contrôle favorable, pas une négation.
  t = t.replace(/\b(sans|pas de|aucune?) (contre[- ]visite|defaillances?(?: majeures?| critiques?)?|defauts?)\b/g, 'favorable');

  // « contrôle technique 03/2027 », « vignette ct 03 2027 » : un mois à venir sans verbe de visite, c'est la vignette, donc la date limite.
  const vignette = /\bct\b/.test(t) && !/\b(passee?|faite?s?|effectuee?|refaite?|repasse\w*|contre[- ]visite|rdv|rendez|prevue?|\?)/.test(t) ? /(?<![\d/.-])(0?[1-9]|1[0-2])[/ ](20\d{2})(?![\d/])/.exec(t) : null;
  if (vignette && `${vignette[2]}-${vignette[1]!.padStart(2, '0')}` > aujourdhui.slice(0, 7) && t.replace(vignette[0], '').replace(/\b(ct|vignette|le|la|du|mon|ma|sur|pare[- ]brise|valable|ok|en|de)\b/g, '').trim().length <= 3) {
    return { entretiens: [{ type: 'ct-validite', date: `${vignette[2]}-${vignette[1]!.padStart(2, '0')}-01`, approx: true, km: '', ou: 'tous' }], doute: true };
  }
  // Date limite du contrôle technique : « ct ok jusqu'au 12 mars 2027 », « prochain ct avant le 12/03/2027 », « ct valable jusqu'en mars ».
  if (/\bct\b/.test(t) && /\b(jusqu|valable|a refaire avant|a repasser avant|a passer avant|a faire avant|au plus tard|prochain ct|expire|limite)\b/.test(t)) {
    if (/\?|€|\b(devis|rdv|rendez|contre[- ]visite|defavorable|refuse?|peut[- ]etre|je crois|vidange|plaquettes|pneus)\b/.test(t) || AUTRES_ORGANES.test(t) || AILLEURS.test(t) || PAS_SUR.test(t.replace(/\bcontrole (de|des)\b|\ba (?:re)?(?:passer|faire) avant\b/g, ''))) return null;
    // La date limite est celle qui suit « jusqu’au », « avant le »… : « ct passé le 3 novembre, valable 2 ans » donne la date de la visite, pas la limite.
    const apres = t.slice(t.search(/\b(jusqu|valable|a refaire avant|a repasser avant|a passer avant|a faire avant|au plus tard|prochain ct|expire|limite)/));
    const visite = /\b(passee?|faits?|effectuee?) (le |du |au )?(\d|hier|avant[- ]hier|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/.test(t);
    const limite = lireDateFuture(apres, aujourdhui) ?? (visite ? null : lireDateFuture(t, aujourdhui));
    if (limite === 'invalide' || (limite === null && !visite) || (limite !== null && limite.date <= aujourdhui)) return null;
    // « à passer avant mars » : une intention sans jour, pas une date limite lue sur un papier.
    if (limite !== null && limite.approx && /\ba (?:passer|faire) avant\b/.test(t)) return null;
    if (limite !== null && visite && !limite.approx) {
      // « ct fait le 4 septembre 2025 valable jusqu'au 10 octobre 2027 » : un contrôle favorable vaut deux ans (veille de l'anniversaire).
      // Si la date limite dite s'en écarte de plus d'un mois, l'une des deux est fausse : la question est posée, rien n'est appliqué.
      const lueVisite = lireDate(t.slice(0, t.search(/\b(jusqu|valable|a refaire avant|a repasser avant|a passer avant|a faire avant|au plus tard|prochain ct|expire|limite)/)), aujourdhui);
      if (lueVisite && lueVisite !== 'invalide' && !lueVisite.approx && lueVisite.date <= aujourdhui) {
        const attendue = deuxAnsApres(lueVisite.date);
        if (Math.abs(Date.parse(attendue) - Date.parse(limite.date)) > 31 * 86_400_000) {
          return { entretiens: [{ type: 'ct', date: lueVisite.date, km: '', ou: 'tous' }], doute: true, ecartCt: { dite: limite.date, attendue } };
        }
      }
    }
    if (limite !== null) return { entretiens: [{ type: 'ct-validite', date: limite.date, approx: limite.approx, km: '', ou: 'tous' }], doute: limite.approx };
    // Aucune date limite dite, mais la date de la visite l'est : c'est un contrôle passé, lu comme tel ci-dessous.
    t = t.replace(/[,;]? ?\b(valable|jusqu)\b.*$/, '');
  }

  // « vidange faite hier 189 euros », « plaquettes changées, facture 240€ » : le prix payé ne rend pas l'entretien moins fait.
  if (/\b(faite?s?|changee?s?|remplacee?s?|passee?|refaite?s?|effectuee?s?)\b/.test(t) && !/\bdevis\b/.test(t)) t = t.replace(/[,;]? ?\b(?:pour |facture (?:de )?|paye\w* |cout\w* |prix )?\d+(?:[.,]\d+)? ?(?:€|(?:eur|euros?)\b)/g, ' ').replace(/ +/g, ' ').trim();
  // « révision : vidange faite, plaquettes changées, pneus avant mesurés à 3 mm » : la mesure se lit à part (comme une note), le reste est bien fait.
  if (/\b(faite?s?|changee?s?|remplacee?s?|refaite?s?|effectuee?s?)\b/.test(t.replace(/\b(pneus?|plaquettes?)\b[^,;.]*?\d+(?:[.,]\d+)? ?mm\b/g, ''))) {
    t = t.replace(/[,;]? ?(?:et )?\b(?:pneus?|plaquettes?)\b[^,;.]*?\d+(?:[.,]\d+)? ?mm\b/g, ' ').replace(/ +/g, ' ').trim();
  }
  // « mon mari avait fait la vidange », « ma femme a changé les pneus » : un proche qui s'occupait de cette voiture, pas une autre voiture.
  // La phrase est lue, mais rien ne s'applique sans un « oui ».
  const PROCHE = /\b(?:mon|ma) (?:mari|femme|fils|fille|pere|mere|frere|soeur|compagnon|compagne) (?:l |les )?(?:a|avait|est|etait)\b/;
  const parUnProche = PROCHE.test(t) && !/\b(?:voiture|auto|vehicule|caisse|bagnole) (?:de|du|d)\b/.test(t);
  if (parUnProche) t = t.replace(new RegExp(PROCHE.source, 'g'), 'on a');
  if (PAS_FAIT.test(t) || PAS_SUR.test(t) || AILLEURS.test(t) || /€/.test(t) || AUTRES_ORGANES.test(t)) return null;
  // « vidange de la twingo », « ct sur la 308 » : la voiture est nommée, ce n'est peut-être pas celle-ci. Jamais appliqué sans un oui.
  const voitureNommee = /\b(?:vidange|ct|plaquettes|pneus) (?:de|sur|a|pour) (?:la|le|l|ma|mon) \w+|\b(?:sur|pour) (?:la|le|l|ma|mon) (?!voiture\b|auto\b)\w+/.test(t);
  // Une phrase par morceau : « vidange faite hier, pneus avant changés le 3 novembre ».
  const morceaux = t.split(/ et | puis | ainsi que |[,;+.]+ (?=\D)|[;+]/).map((x) => x.trim()).filter(Boolean);
  const dates = morceaux.map((x) => lireDate(x, aujourdhui));
  if (dates.some((d) => d === 'invalide')) return null;
  const lues = dates.filter((d): d is DateLue => d !== null && d !== 'invalide');
  if (lues.some((d) => d.date > aujourdhui)) return null;
  const commune = new Set(lues.map((d) => d.date)).size === 1 ? lues[0]! : null;
  const entretiens: PhraseEntretien[] = [];
  // « hier ou avant-hier », « vers le 3 novembre », « entre le 3 et le 5 », « après le 3 » : la date n'est pas sûre.
  const dateFloue = /\b(vers|autour|entre|apres|aux alentours|environ|a peu pres)\b|\bavant l[ea]s?\b| ou /.test(t);
  // Un seul pneu, deux pneus sans dire lesquels, un côté : ce n'est pas le train entier, à confirmer.
  const pneuSeul = /\bpneu\b/.test(aplatir(texte)) || /\b(un|1|2|deux|3|trois) pneus\b|\b(droite?|gauche)\b/.test(t);
  // « changé les pneus avant hier » : avant-hier, ou les pneus avant hier ? Les deux se lisent : jamais appliqué sans un oui.
  const avantHierAmbigu = /\b(pneus|plaquettes) avant hier\b/.test(corriger(aplatir(texte.replace(/avant-hier/gi, 'avanthier'))));
  let doute = voitureNommee || dateFloue || avantHierAmbigu || parUnProche;
  for (let i = 0; i < morceaux.length; i++) {
    const x = morceaux[i]!;
    let sujets = SUJETS.filter(([, r]) => r.test(x)).map(([s]) => s);
    // « freins changés », « révision faite » : seulement si le sujet lui-même n'est pas nommé ailleurs dans la phrase.
    const voisins = VOISINS.filter(([s, r]) => r.test(x) && !sujets.includes(s) && !SUJETS.find(([n]) => n === s)![1].test(t)).map(([s]) => s);
    if (voisins.length) { sujets = [...sujets, ...voisins]; doute = true; }
    for (const sujet of sujets) {
      // Le verbe est dans le même morceau, ou dans le suivant quand il est mis en commun (« vidange et ct faits hier »).
      const suivant = morceaux.slice(i + 1).find((y) => FAIT[sujet].test(y) && /\b(faite?s?|fais|ok|effectuee?s?|changee?s?|remplacee?s?)\b/.test(y));
      // « changé les plaquettes avant et les 2 pneus avant » : le verbe dit en tête vaut pour la suite de l'énumération.
      const verbeEnTete = i > 0 && (sujet === 'pneus' || sujet === 'plaquettes') && /\b(?:changee?s?|remplacee?s?|refaite?s?|montee?s?|posee?s?)\b/.test(morceaux[0]!) && !/\b(?:a |pas|faut|prevoir|mesur\w*)\b|\d ?mm\b/.test(x);
      const dit = FAIT[sujet].test(x) || verbeEnTete || (voisins.includes(sujet) && /\b(faite?s?|fais|ok|effectuee?s?|changee?s?|remplacee?s?|neufs?|refaite?s?)\b/.test(x));
      const d = (dates[i] as DateLue | null) ?? commune;
      // « pneus avant mesurés à 3 mm » dans une révision : c'est une mesure, lue à part ; le reste de la phrase compte quand même.
      if (!dit && (sujet === 'pneus' || sujet === 'plaquettes') && /\d(?:[.,]\d+)? ?mm\b/.test(x)) continue;
      // « les plaquettes c'était bon encore » à côté d'une vidange : un avis, pas un changement ; la vidange compte quand même.
      if (!dit && (sujet === 'pneus' || sujet === 'plaquettes') && entretiens.length && /\b(bon(?:ne)?s?|ok|ras|correcte?s?|nickel|encore bien)\b/.test(x)) continue;
      if (!dit && !suivant) {
        // Sans verbe : « vidange hier », « ct le 3/11 ». Très probablement fait, à confirmer ; jamais pour plaquettes ou pneus (mesure ? usure ?).
        if ((sujet !== 'vidange' && sujet !== 'ct') || !d || voisins.includes(sujet)) return null;
        // « ct en juin » : le mois seul, sans verbe ni année, se lit aussi bien comme l'échéance à venir. Rien n'est proposé.
        if (sujet === 'ct' && /\b(?:en|au mois de|debut|fin|mi) (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b(?! \d)/.test(t) && !/\bdernier\b/.test(t)) return null;
        doute = true;
      }
      // « pneus neufs samedi », « plaquettes à changer lundi » : samedi dernier ou samedi prochain ? Un adjectif ou un infinitif ne le dit pas.
      if (/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|prevue?s?|rdv|rendez)\b/.test(t) && !/\bderniere?\b/.test(t) && /\b(neufs?|neuves?|changer|remplacer|refaire|prevue?s?|rdv|rendez)\b/.test(x) && !/\b(faite?s?|changee?s?|remplacee?s?|effectuee?s?|refaite?s?|montee?s?|poses?|posee?s?)\b/.test(x)) doute = true;
      if (!d) { if (lues.length > 1) return null; doute = true; }
      if (d?.approx) doute = true;
      if (sujet === 'pneus' && pneuSeul && !(/\b(2|deux) pneus\b/.test(t) && /\b(avant|arriere)\b/.test(x.replace(/\bavant[- ]hier\b/g, '')))) doute = true;
      // « juste avant l'été », « avant le 10 », « avant les vacances » : une date, pas l'essieu avant.
      const avant = /\bavant\b/.test(x.replace(/\bavant[- ]hier\b/g, '').replace(/\bavant (?:l |le |la |les |cet |cette |d |de |noel\b|pacques\b|paques\b)\S*/g, ''));
      const arriere = /\barriere\b/.test(x);
      const km = lireKm(x) || (commune || lues.length <= 1 ? lireKm(t) : '');
      // « CT fait aujourd'hui à 245 200 km » : le kilométrage dit est gardé (il sert de relevé), comme pour une vidange.
      entretiens.push({ type: sujet, date: d?.date ?? null, ...(d?.approx ? { approx: true } : {}), km, ou: sujet === 'plaquettes' || sujet === 'pneus' ? (avant && !arriere ? 'avant' : arriere && !avant ? 'arriere' : 'tous') : 'tous' });
    }
  }
  if (!entretiens.length || new Set(entretiens.map((e) => e.type)).size !== entretiens.length) return null;
  // « changer » pour « changé » ne se lit comme un fait que si la phrase dit quand.
  if (/\b(changer|remplacer)\b/.test(t) && entretiens.some((e) => !e.date)) return null;
  // Sans date lue : « vidange faite » peut vouloir dire aujourd'hui ; « vidange faite au printan » sûrement pas.
  const sansDate = entretiens.some((e) => !e.date);
  const reste = t.replace(/\b\d[\d .]*km\b/g, ' ').replace(MOTS_NEUTRES, ' ').replace(/[^a-z ]/g, ' ').split(' ').filter((m) => m.length >= 3);
  return { entretiens, doute, ...(sansDate && reste.length ? { dateIllisible: true } : {}), ...(avantHierAmbigu ? { avantHier: true } : {}) };
}

/** Une phrase, un seul entretien, sans aucun doute ; null sinon. (Lecture stricte, gardée pour les appels simples.) */
/**
 * Pourquoi une phrase qui dit pourtant « c'est fait » n'a rien changé : sa date n'existe pas (31/02) ou est dans le futur.
 * Sert seulement à l'expliquer, pour qu'une note rangée sans effet ne passe pas pour un rappel mis à jour.
 */
export function dateRefusee(texte: string, aujourdhui: string): 'impossible' | 'future' | null {
  const t = corriger(aplatir(texte));
  if (t.length > 160 || !/\b(vidange|ct|plaquettes|pneus)\b/.test(t) || PAS_FAIT.test(t) || PAS_SUR.test(t) || AILLEURS.test(t)) return null;
  const d = lireDate(t, aujourdhui);
  return d === 'invalide' ? 'impossible' : d !== null && d.date > aujourdhui ? 'future' : null;
}

/**
 * Un rendez-vous ou une intervention prévue à une date précise (« rdv garage mardi pr les freins », « vidange prévue le 20/12 ») :
 * la date du rappel, ou null si rien n'est prévu clairement (question, doute, date floue ou passée).
 */
export function rendezVousDit(texte: string, aujourdhui: string): string | null {
  return rendezVous(texte, aujourdhui)?.date ?? null;
}

export interface RendezVous {
  date: string;
  /** Heure dite (« 8h30 », « à 14 h », « 9:15 »), au format HH:MM ; absente sinon. */
  heure?: string;
  /** « la semaine prochaine » : aucun jour n'est dit, le rappel part le lundi, au début de la semaine. */
  debutDeSemaine?: boolean;
}

/** « 08:30 » → « 8 h 30 », « 14:00 » → « 14 h ». */
export const heureFr = (h: string) => `${Number(h.slice(0, 2))} h${h.slice(3) === '00' ? '' : ` ${h.slice(3)}`}`;

/** L'heure dite dans une phrase (« 8h », « 8h30 », « à 14 h », « 9:15 »), au format HH:MM ; null sinon. */
export function heureDite(texte: string): string | null {
  const t = aplatir(texte);
  const m = t.match(/(?<![\d,.])(\d{1,2}) ?(?:h|heures?)(?: ?(\d{2}))?(?![\d])(?! ?(?:de route|de trajet|de travail))/) ?? t.match(/(?<![\d,.:])(\d{1,2}):(\d{2})(?![\d:])/);
  if (!m || /\bdans \d{1,2} ?(?:h|heures?)\b/.test(t)) return null;
  const h = Number(m[1]);
  const mn = m[2] ? Number(m[2]) : 0;
  // Un garage, un centre de contrôle : entre 6 h et 21 h. Au-delà, ce n'est sans doute pas une heure.
  if (h < 6 || h > 21 || mn > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;
}

/**
 * Un rendez-vous ou une intervention prévue : sa date, et son heure si elle est dite. Null si rien n'est prévu
 * clairement (question, doute, date floue ou passée). Une contre-visite datée en est un (« contre-visite le 12 décembre »).
 */
export function rendezVous(texte: string, aujourdhui: string, maintenant?: string): RendezVous | null {
  let date = dateDuRendezVous(texte, aujourdhui);
  if (!date) return null;
  const heure = heureDite(texte);
  // « rdv vendredi 8h30 » écrit le vendredi à 7 h : c'est tout à l'heure, pas dans une semaine.
  const jourDit = new RegExp(`\\b(${JOURS.join('|')})\\b`).exec(corriger(aplatir(texte)))?.[1];
  if (maintenant && heure && heure > maintenant && jourDit && JOURS.indexOf(jourDit) === new Date(`${aujourdhui}T00:00:00Z`).getUTCDay() && !/\b(prochain|suivant|en huit)\b/.test(aplatir(texte)) && Date.parse(date) - Date.parse(aujourdhui) === 7 * 86_400_000) date = aujourdhui;
  const semaine = /\bsemaine prochaine\b/.test(aplatir(texte)) && !/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|le \d)/.test(aplatir(texte));
  return { date, ...(heure ? { heure } : {}), ...(semaine ? { debutDeSemaine: true } : {}) };
}

/** Mots qui disent un rendez-vous : « rdv », « prévu », « contre-visite », ou « garage » suivi d'un moment (« garage la semaine prochaine »). */
export const MOTS_RENDEZ_VOUS = /\b(rdv|rendez[- ]vous|prevue?s?|reservee?s?|programmee?s?|contre[- ]visite)\b|\b(garage|garagiste|centre|midas|norauto|speedy|feu vert|carglass|point s|euromaster)\b.*\b(demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine prochaine|ce soir|ce matin|cet apres[- ]midi|le \d{1,2}|dans \d{1,2} (?:jours?|semaines?))\b/;

/**
 * Une phrase de rendez-vous dont la date est déjà passée (« contre-visite le 3 décembre » écrit fin janvier) :
 * rien n'est créé, mais l'appli doit le dire plutôt que de ranger la note sans un mot.
 */
export function rendezVousPasse(texte: string, aujourdhui: string): boolean {
  const t = corriger(aplatir(texte));
  if (!MOTS_RENDEZ_VOUS.test(t) || rendezVous(texte, aujourdhui) || /\?|\b(annulee?s?|faite?s?|passee?s?|effectuee?s?)\b/.test(t)) return false;
  const d = lireDateFuture(t, aujourdhui);
  if (d && d !== 'invalide' && !d.approx && Date.parse(d.date) - Date.parse(aujourdhui) > 300 * 86_400_000) return true;
  const l = lireDate(t, aujourdhui, false);
  return !!l && l !== 'invalide' && !l.approx && l.date < aujourdhui;
}

function dateDuRendezVous(texte: string, aujourdhui: string): string | null {
  // « rdv reporté à lundi 14h », « rdv lundi 23 (reporté) » : la date dite est la nouvelle, comme « décalé à ». « rdv de jeudi reporté », sans nouvelle date, reste sans rappel.
  const t0 = corriger(aplatir(texte)).replace(/\b(?:reporte|repousse|decale)e?s? (?=(?:a|au|pour|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|le \d)\b)|\(\s*(?:reporte|repousse|decale)e?s?\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
  // SMS du garage (« votre KUGA est attendu le 03/12/2026 à 8h30 pour révision annuelle. Merci de confirmer… ») : seule la phrase du rendez-vous compte.
  const sms = /\battendue?s? (le [^.!?]{0,40}?)(?: pour ([^.!?]{0,60}))?(?:[.!]|$)/.exec(t0);
  const t = sms ? `rdv ${sms[1]}${sms[2] ? ` pour ${sms[2]}` : ''}`.trim() : t0;
  if (t.length > 140 || /\?/.test(t) || !MOTS_RENDEZ_VOUS.test(t) || /\b(pas|annulee?s?|reportee?s?|peut[- ]etre|faut|faudra|faudrait|prendre|penser|ou|faite?s?|passee?s?|effectuee?s?)\b/.test(t)) return null;
  const jour = (n: number) => iso(new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + n * 86_400_000));
  if (/\bapres[- ]demain\b/.test(t)) return jour(2);
  if (/\bdemain\b/.test(t)) return jour(1);
  // « rdv ce soir », « rdv tout à l'heure » : aujourd'hui même.
  if (/\b(ce soir|cet apres[- ]midi|ce matin|aujourd hui|tout a l heure|tantot)\b/.test(t)) return aujourdhui;
  // « la semaine prochaine » sans jour : le lundi qui vient, le rappel ne peut qu'être en avance.
  if (/\bsemaine prochaine\b/.test(t) && !new RegExp(`\\b(${JOURS.join('|')}|le \\d)`).test(t)) {
    return jour((8 - new Date(`${aujourdhui}T00:00:00Z`).getUTCDay()) % 7 || 7);
  }
  let m: RegExpMatchArray | null;
  if ((m = t.match(/(?<![\d./-])(\d{1,2})\/(\d{1,2})(?![\d./-])/))) {
    // « le 20/12 » sans année : la prochaine fois que ce jour arrive.
    const an = Number(aujourdhui.slice(0, 4));
    for (const a of [an, an + 1]) {
      const d = new Date(Date.UTC(a, Number(m[2]) - 1, Number(m[1])));
      if (d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[1]) && iso(d) > aujourdhui) return iso(d);
    }
    return null;
  }
  const d = lireDateFuture(t, aujourdhui);
  if (d === 'invalide') return null;
  // « rdv le 10 novembre » dit le 16 novembre : c'est passé, pas dans un an. Aucun rappel n'est inventé.
  if (d) return d.approx || d.date <= aujourdhui || Date.parse(d.date) - Date.parse(aujourdhui) > 300 * 86_400_000 ? null : d.date;
  if ((m = t.match(/\bdans (\d{1,2}) (jours?|semaines?)\b/))) return jour(Number(m[1]) * (m[2]!.startsWith('s') ? 7 : 1));
  // « jeudi 26 », « le 15 » : le numéro du jour fait foi, c'est la prochaine fois qu'il arrive.
  if ((m = t.match(new RegExp(`\\b(?:le|au|${JOURS.join('|')}) (\\d{1,2})(?! ?(?:h|heures?|:|\\d|/|km|€|euros?|ans?|mois|jours?|semaines?))\\b`)))) {
    const n = Number(m[1]);
    for (let i = 1; i <= 62; i++) if (Number(jour(i).slice(8, 10)) === n) return jour(i);
    return null;
  }
  if ((m = t.match(new RegExp(`\\b(${JOURS.join('|')})\\b(?! dernier)`)))) {
    const ecart = (JOURS.indexOf(m[1]!) - new Date(`${aujourdhui}T00:00:00Z`).getUTCDay() + 7) % 7 || 7;
    return jour(ecart);
  }
  return null;
}

/**
 * Contrôle technique et contre-visite dits dans une note : « contre-visite ok le 5 novembre », « ct fait le 20/10/2026,
 * contre-visite le 5/11/2026 », « ct le 20 octobre avec contre-visite ». Null si la phrase n'en parle pas clairement
 * (question, autre voiture, contre-visite à venir ou ratée, date floue).
 */
export function contreVisiteDite(texte: string, aujourdhui: string): { controle: string | null; contreVisite: string | null; auMois?: boolean } | null {
  const t = corriger(aplatir(texte)).replace(/contre[- ]?visite/g, 'contrevisite');
  if (t.length > 160 || !/\bcontrevisite\b/.test(t) || /\?/.test(t) || AILLEURS.test(t) || AUTRES_ORGANES.test(t)) return null;
  const i = t.indexOf('contrevisite');
  const avant = t.slice(0, i);
  const apres = t.slice(i + 'contrevisite'.length);
  // « ct pas bon le 2 novembre, contre visite à faire » : le contrôle est daté, la contre-visite reste à passer.
  if (/^[ ,.;:-]*(?:est |reste )?(?:a (?:faire|passer|prendre|repasser)\b|avant (?:le|du)\b)/.test(apres) && /\bct\b/.test(avant) && !/\?/.test(t)) {
    const d = lireDate(avant, aujourdhui);
    if (d && d !== 'invalide' && !d.approx && d.date <= aujourdhui) return { controle: d.date, contreVisite: null };
  }
  // « ct passé le 10 novembre, contre-visite pour les feux » : la raison de la contre-visite suit, elle reste à passer.
  if (/^[ ,.;:-]*(?:a (?:faire|passer) )?(?:pour|pr) (?:(?:les?|la|l|des|un|une|mes|ses) )?[a-z]/.test(apres) && /\bct\b/.test(avant)) {
    const d = lireDate(avant, aujourdhui);
    // « …, contre visite pour un feu stop, repassé le 10 avril ok » : la suite dit qu'elle est passée, et quand.
    const suite = apres.replace(/^.*?(?=\b(?:repasse\w*|re ?passee?|refaite?|passee?|faite?)\b)/, '');
    const passee = suite !== apres ? lireDate(suite, aujourdhui) : null;
    if (d && d !== 'invalide' && !d.approx && d.date <= aujourdhui && passee && passee !== 'invalide' && !passee.approx && passee.date > d.date && passee.date <= aujourdhui) return { controle: d.date, contreVisite: passee.date };
    if (d && d !== 'invalide' && !d.approx && d.date <= aujourdhui) return { controle: d.date, contreVisite: null };
  }
  // « ct fé le 25 fev contre visite plakette », « ct fait aujourd'hui contre-visite freins » : la raison suit, sans « pour ». La contre-visite reste à passer.
  if (/^[ ,.;:-]*(?:(?:les?|la|l|des|aux?) )?(?:plaquettes|freins?|feux?|phares?|pneus|echappement|pollution|eclairage|direction|retro\w*|ceintures?|essieu|carrosserie|fuite)\b[a-z0-9 ]{0,30}$/.test(apres) && /\bct\b/.test(avant)) {
    // « ct fait contre visite feux arriere 70k » : sans date, « fait » dit aujourd'hui (proposé, jamais appliqué seul).
    const d = lireDate(avant, aujourdhui) ?? (/\b(?:fait|passe)\s*$/.test(avant.trim()) ? { date: aujourdhui, approx: false } : null);
    if (d && d !== 'invalide' && !d.approx && d.date <= aujourdhui) return { controle: d.date, contreVisite: null };
  }
  if (/\b(defavorable|refusee?|ratee?|echec|ko|recalee?|a passer|a faire|a prendre|a repasser|prevue?|rdv|rendez|demain|prochaine?|dans \d|avant le|jusqu|pas|non|peut[- ]etre|pense|crois)\b/.test(apres)) return null;
  // « contre visite faite 05/03 », « ct fait 12/02 » : le jour et le mois juste après « fait », c'est une date (comme « le 05/03 »).
  const precise = (x: string) => { const y = x.replace(/\b(faite?s?|ok|passee?s?|effectuee?s?) (\d{1,2}\/\d{1,2})\b(?!\/)/, '$1 le $2'); const d = lireDate(y, aujourdhui, /\ble \d{1,2}\/\d{1,2}\b/.test(y)); return d && d !== 'invalide' && !d.approx && d.date <= aujourdhui ? d.date : null; };
  const controle = /\bct\b/.test(avant) ? precise(avant) : null;
  // « contre visite faite en mai 2027 » : dite au mois, elle compte quand même (la validité part du contrôle initial, pas d'elle).
  const auMois = (x: string) => { const d = lireDate(x, aujourdhui); return d && d !== 'invalide' && d.approx && /\b(?:en|au mois de|debut|fin|mi) [a-z]+(?: \d{4})?\b/.test(x) && d.date <= aujourdhui ? `${d.date.slice(0, 8)}01` : null; };
  const contreVisite = precise(apres) ?? (/\b(faite?|passee?|passer|ok|effectuee?|validee?|reussie)\b/.test(apres) ? auMois(apres) : null);
  // « contre-visite le 3 décembre » tout court : passée ou à venir ? Seul un mot qui dit qu'elle est faite, ou la date du contrôle, le dit.
  // « contre visite passer le 10 decembre c bon » : « passer » (mal accordé) suivi d'une date passée, ou « c'est bon », dit qu'elle est faite.
  const faite = /\b(ok|favorable|passee?|faite?|validee?|reussie|bonne?|effectuee?)\b/.test(apres) || /^[ ,.;:-]*passer\b/.test(apres) || !!controle;
  if (contreVisite) return !faite || (controle && controle >= contreVisite) ? null : { controle, contreVisite, ...(precise(apres) ? {} : { auMois: true }) };
  // « ct le 20 octobre avec contre-visite » : le contrôle est daté, la contre-visite reste à passer.
  // « ct fait 12/02/2027 contre visite » : la contre-visite nommée à la fin, sans date, est aussi celle qui reste à passer.
  if (controle && (/\b(avec|et|plus)( une)?$/.test(avant.trim()) || !apres.trim())) return { controle, contreVisite: null };
  return null;
}

/** « j'ai 72500 au compteur », « compteur 72 500 », « 72500 km au compteur » : un relevé, rien d'autre. */
export function compteurDit(texte: string): number | null {
  // « 125k » : cent vingt-cinq mille.
  // « 186 3OO » (la lettre O pour un zéro), « 186.300 » (le point des milliers) : le compteur tapé vite, entre deux rendez-vous.
  const t = aplatir(texte).replace(/\b(?=[\do]*\d)[\do]{2,3} ?[\do]{3}\b/g, (x) => x.replace(/o/g, '0')).replace(/\b(\d{2,3})\.(\d{3})\b/g, '$1 $2').replace(/\b(\d{2,3}) ?k\b/g, '$1000');
  // Un nombre seul (« 124500 », « km 127000 », « j'en suis à 126 000 ») : à cinq chiffres ou plus, c'est le compteur.
  const seul = t.match(/^(?:j en suis a |je suis a |km |kilometres? |on est a )?(\d{2,3} ?\d{3})(?: ?km| ?kilometres?)?$/);
  // « 124 500 km » tout court garde son chemin habituel (la fiche du compteur l'envoie ainsi, avec ses propres questions).
  if (seul && !/^\d[\d ]* ?km$/.test(t)) return Number(seul[1]!.replace(/ /g, ''));
  if (t.length > 60 || !/\b(compteur|kilometrage|odometre)\b/.test(t) || /\b(vidange|ct|controle|plaquettes?|pneus?|freins?|faux|pas|vers|environ|a|quand|prochaine?|dans)\b|\?/.test(t)) return null;
  const nombres = t.match(/\d[\d ]{2,8}/g)?.map((x) => Number(x.replace(/ /g, ''))) ?? [];
  return nombres.length === 1 && nombres[0]! >= 100 && nombres[0]! <= 2_000_000 ? nombres[0]! : null;
}

/**
 * « je roule environ 25000 km par an », « 25 000 km/an », « je fais 15k par an » : le rythme annuel dit par l'utilisateur.
 * Une question, une autre voiture ou un passé lointain (« avant je faisais ») ne déclarent rien.
 */
export function kmParAnDit(texte: string): number | null {
  const t = aplatir(texte).replace(/\b(\d{1,3}) ?k\b/g, '$1000').replace(/\bkm ?\/ ?an\b/g, 'km par an');
  if (t.length > 80 || /\?|\b(faisais|roulais|avant|combien|ancienne|autre|moto|femme|mari)\b/.test(t)) return null;
  const m = t.match(/(\d{1,3}(?: ?\d{3})?) ?(?:km|kilometres?|bornes)? ?(?:par an|a l annee|par annee|chaque annee|l an)\b/);
  if (!m) return null;
  const n = Number(m[1]!.replace(/ /g, ''));
  return n >= 1000 && n <= 150_000 ? n : null;
}

/**
 * « vidange tous les 20 000 km », « ma vidange c'est tous les 2 ans ou 30000 km », « vidange chaque année » :
 * le rappel de vidange que la personne veut, dit en clair. Une question, ou un passé (« je la faisais »), n'en est pas un.
 */
export function intervalleVidangeDit(texte: string): { mois: number | null; km: number | null } | null {
  // « tout les » (la faute la plus courante), « ts les », « vidanges » : compris comme « tous les ».
  const t = aplatir(texte).replace(/\b(\d{1,3}) ?k\b/g, '$1000').replace(/\b(?:tout|ts|tou)s? les\b/g, 'tous les').replace(/\btoute les\b/g, 'toutes les')
    // « non en fait », « en fait c'est » : une tournure, pas un entretien fait. « kms » : des kilomètres.
    .replace(/\ben fait\b/g, ' ').replace(/(\d) ?kms\b/g, '$1 km');
  if (t.length > 100 || !/\bvidanges?\b/.test(t) || /\?|\b(faisais|faisait|avant|combien|ancienne|autre|moto|fait|faite|faites|passee?)\b/.test(t)) return null;
  if (!/\b(tous les|toutes les|chaque|tous|par an|une fois par)\b/.test(t)) return null;
  const kmM = t.match(/(?<!\d)(\d{1,2}(?: ?\d{3})|\d{4,5}) ?(?:km|kilometres?|bornes)?\b(?! ?(?:mois|ans?)\b)/);
  const km = kmM ? Number(kmM[1]!.replace(/ /g, '')) : null;
  const ans = t.match(/\b(?:tous les|toutes les|ou|et) (\d|deux|trois) ans\b/);
  const mois = t.match(/\b(?:tous les|toutes les|ou|et) (\d{1,2}) mois\b/);
  const parAn = /\b(tous les ans|chaque annee|une fois par an|par an|chaque an|(?:ou|et) (?:1|un) an)\b/.test(t);
  const nAns = ans ? ({ deux: 2, trois: 3 } as Record<string, number>)[ans[1]!] ?? Number(ans[1]) : null;
  const m = mois ? Number(mois[1]) : nAns ? nAns * 12 : parAn ? 12 : null;
  const kmOk = km !== null && km >= 3000 && km <= 50_000 ? km : null;
  if (km !== null && kmOk === null) return null;
  if (m !== null && (m < 3 || m > 48)) return null;
  return kmOk || m ? { mois: m, km: kmOk } : null;
}

export function lirePhraseEntretien(texte: string, aujourdhui: string): PhraseEntretien | null {
  const r = lirePhrasesEntretien(texte, aujourdhui);
  if (!r || r.entretiens.length !== 1) return null;
  const e = r.entretiens[0]!;
  if (r.doute && e.date !== null) return null;
  return e;
}

const NOMBRES_DITS: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000,
};
const sansAccent = (m: string) => m.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const valeurDite = (mots: string[]): number => {
  let total = 0;
  let courant = 0;
  for (const m of mots) {
    if (m === 'et') continue;
    const v = NOMBRES_DITS[m]!;
    if (v === 100) courant = (courant || 1) * 100;
    else if (v === 1000) { total += (courant || 1) * 1000; courant = 0; }
    else if (v === 20 && courant % 100 === 4) courant += 76; // quatre-vingt
    else courant += v;
  }
  return total + courant;
};

/**
 * La dictée écrit parfois les nombres en lettres (« vidange faite à cent quatre vingt dix mille », « le dix janvier »,
 * « trois virgule cinq millimètres ») : ils sont remis en chiffres. Un mot seul (« un bruit », « pneu neuf ») ne l'est que suivi
 * d'une unité, d'un mois ou d'une virgule dite : rien d'autre n'est touché.
 */
export function chiffresDits(texte: string): string {
  const jetons = texte.split(/(\s+|-|[,;:!?.](?!\d))/);
  const mots = jetons.map((j, i) => (i % 2 === 0 ? sansAccent(j) : null));
  const suivant = (i: number) => { for (let k = i + 2; k < mots.length; k += 2) if (mots[k]) return mots[k]!; return ''; };
  const precedent = (i: number) => { for (let k = i - 2; k >= 0; k -= 2) if (mots[k]) return mots[k]!; return ''; };
  const UNITE = /^(mm|millimetres?|km|kms|kilometres?|bornes|virgule|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/;
  let sortie = '';
  let i = 0;
  while (i < jetons.length) {
    const m = mots[i];
    if (m && m in NOMBRES_DITS) {
      const run: number[] = [i];
      let k = i + 2;
      while (k < jetons.length) {
        const w = mots[k];
        if (w && w in NOMBRES_DITS) { run.push(k); k += 2; continue; }
        // « soixante et onze », « vingt et un » : le « et » fait partie du nombre.
        if (w === 'et' && ['un', 'onze'].includes(mots[k + 2] ?? '')) { run.push(k); k += 2; continue; }
        break;
      }
      const dernier = run[run.length - 1]!;
      const nombreMots = run.filter((x) => mots[x] !== 'et').length;
      const seulMotArticle = nombreMots === 1 && (m === 'un' || m === 'une');
      if (!seulMotArticle && (nombreMots >= 2 || UNITE.test(suivant(dernier)) || precedent(i) === 'virgule')) {
        sortie += String(valeurDite(run.map((x) => mots[x]!)));
        i = dernier + 1;
        continue;
      }
    }
    sortie += jetons[i];
    i += 1;
  }
  return sortie.replace(/(\d+) virgule (\d+)/gi, '$1,$2').replace(/(\d+(?:,\d+)?) ?millim[eè]tres?\b/gi, '$1 mm');
}
