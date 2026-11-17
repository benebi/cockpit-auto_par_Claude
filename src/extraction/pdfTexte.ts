/** Sous-ensemble de pdf.js utilisé : identique dans la version Node et la version navigateur. */
export type ChargeurPdf = (o: { data: Uint8Array; useSystemFonts?: boolean; isEvalSupported?: boolean }) => {
  promise: Promise<{
    numPages: number;
    getPage(i: number): Promise<{ getTextContent(): Promise<{ items: ({ str: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number } | object)[] }> }>;
    destroy(): Promise<void>;
  }>;
};

type Fragment = { str: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number };

/**
 * Texte reconstruit d'après la place des fragments sur la page : ceux qui partagent une ligne de base forment une
 * ligne, lue de gauche à droite. Un document en deux colonnes (libellés à gauche, valeurs à droite) rend ainsi
 * « Date du contrôle  12/03/2025 », comme la lecture d'une photo, au lieu de tous les libellés puis toutes les valeurs.
 * Deux fragments qui se touchent forment un seul mot ; un grand blanc (colonne) donne deux espaces.
 */
function texteParLignes(items: Fragment[]): string {
  const frag = items.filter((i) => i.str !== '').map((i, rang) => {
    const [, , , d = 0, x = 0, y = 0] = i.transform ?? [];
    return { str: i.str.replace(/[\ue000-\uf8ff]/g, ' '), x, y, l: i.width ?? 0, h: i.height || Math.abs(d) || 10, rang };
  });
  const lignes: { y: number; h: number; frag: typeof frag }[] = [];
  for (const f of frag) {
    const ligne = lignes.find((l) => Math.abs(l.y - f.y) < Math.min(l.h, f.h) * 0.5);
    if (ligne) ligne.frag.push(f); else lignes.push({ y: f.y, h: f.h, frag: [f] });
  }
  lignes.sort((a, b) => b.y - a.y);
  let texte = '';
  for (const ligne of lignes) {
    if (ligne.frag.every((f) => f.str.trim() === '')) continue;
    // Un accent combinant est posé en arrière, sur sa lettre : il garde sa place dans l'ordre du fichier.
    ligne.frag.sort((a, b) => (/^[\u0300-\u036f]/.test(a.str) || /^[\u0300-\u036f]/.test(b.str) ? a.rang - b.rang : a.x - b.x || a.rang - b.rang));
    let fin: number | null = null;
    for (const f of ligne.frag) {
      // Blanc seul (Chromium en pose un, très large, entre deux cases d'un tableau) : l'écart entre les mots dit déjà s'il
      // faut un espace ou un blanc de colonne ; compté comme un mot, il collait « Date 27/01/2026 » d'une seule espace.
      if (!f.str.trim()) continue;
      const combinant = /^[\u0300-\u036f]+$/.test(f.str);
      if (fin !== null && !combinant) {
        const blanc = f.x - fin;
        if (blanc > f.h * 1.5) texte = texte.replace(/ +$/, '') + '  ';
        else if (blanc > f.h * 0.2 && !/\s$/.test(texte) && !/^\s/.test(f.str)) texte += ' ';
      }
      texte += fin === null ? f.str.replace(/^\s+/, '') : f.str;
      if (!combinant) fin = f.x + f.l;
    }
    texte = texte.replace(/ +$/, '') + '\n';
  }
  return texte;
}

function texteDansLOrdre(items: Fragment[]): string {
  let texte = '';
  // pdf.js rend le texte par fragments, parfois lettre par lettre (crénage, changement de police pour un accent), et
  // signale lui-même les espaces par des fragments « " " ». Deux fragments qui se touchent sur la même ligne forment
  // un seul mot : en mettre une espace entre eux donnait « contr ô le », « A T E L IE R ».
  let fin: { x: number; y: number; h: number } | null = null;
  for (const item of items) {
    const [, , , d = 0, x = 0, y = 0] = item.transform ?? [];
    const h: number = item.height || Math.abs(d) || fin?.h || 10;
    if (fin && item.str && item.transform && !/\s$/.test(texte) && !/^[\s\u0300-\u036f]/.test(item.str)) {
      const memeLigne = Math.abs(y - fin.y) < h * 0.5;
      if (!memeLigne || x - fin.x > h * 0.2 || x < fin.x - h) texte += ' ';
    } else if (!item.transform && texte && !/\s$/.test(texte)) texte += ' ';
    // Caractères à usage privé (police sans table de correspondance) : illisibles, on ne les garde pas.
    texte += item.str.replace(/[\ue000-\uf8ff]/g, ' ') + (item.hasEOL ? '\n' : '');
    // Un accent combinant est posé en arrière, sur sa lettre : il ne fait pas reculer la fin du mot.
    const combinant: boolean = fin !== null && /^[\u0300-\u036f]+$/.test(item.str);
    if (item.transform) fin = item.hasEOL ? null : combinant ? fin : { x: x + (item.width ?? 0), y, h };
  }
  return texte;
}

/** Texte d'un PDF page par page, en conservant les retours à la ligne. */
export async function textePdf(getDocument: ChargeurPdf, octets: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: new Uint8Array(octets), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const contenu = await (await pdf.getPage(i)).getTextContent();
    const items = contenu.items.filter((i): i is Fragment => 'str' in i);
    const texte = items.length > 0 && items.every((i) => i.transform) ? texteParLignes(items) : texteDansLOrdre(items);
    // pdf.js sépare les fragments par des blancs multiples : on les ramène à une espace.
    // Accents décomposés (« o » suivi d'un circonflexe combinant) : recomposés, sinon « contrôle » n'est plus reconnu.
    pages.push(texte.normalize('NFC').replace(/[ \t]{3,}/g, '  ').replace(/ +\n/g, '\n'));
  }
  await pdf.destroy();
  return pages;
}
