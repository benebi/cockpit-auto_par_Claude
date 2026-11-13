// Corpus élargi de documents fictifs : valeurs, polices, tailles, libellés et mises en page tirés au hasard
// (graine fixe), avec la vérité attendue pour chaque champ. Données entièrement inventées.

function aleatoire(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LETTRES = 'ABCDEFGHJKLMNPQRSTVWXYZ';
const VIN_CARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const POLICES = ['DejaVu Sans', 'DejaVu Serif', 'Liberation Sans', 'Liberation Serif', 'FreeSans', 'FreeSerif', 'Carlito', 'Caladea', 'Inter', 'Bitstream Charter'];
const MONO = ['DejaVu Sans Mono', 'Liberation Mono', 'JetBrains Mono', 'Courier 10 Pitch', 'FreeMono'];
const MARQUES = [['RENAULT', ['CLIO', 'MEGANE', 'CAPTUR', 'TWINGO', 'ZOE']], ['PEUGEOT', ['208', '308', '2008', '3008', 'PARTNER']], ['CITROEN', ['C3', 'C4', 'BERLINGO', 'C5 AIRCROSS']], ['TOYOTA', ['YARIS', 'COROLLA', 'C-HR']], ['VOLKSWAGEN', ['GOLF', 'POLO', 'T-ROC']], ['DACIA', ['SANDERO', 'DUSTER', 'JOGGER']], ['FORD', ['FIESTA', 'FOCUS', 'PUMA']]];
const WMI = { RENAULT: 'VF1', PEUGEOT: 'VF3', CITROEN: 'VF7', TOYOTA: 'VNK', VOLKSWAGEN: 'WVW', DACIA: 'UU1', FORD: 'WF0' };
const VILLES = ['Rennes', 'Brest', 'Nantes', 'Lyon', 'Lille', 'Toulouse', 'Quimper', 'Vannes', 'Angers', 'Dijon', 'Metz', 'Pau'];
const NOMS = ['MARTIN', 'BERNARD', 'LE GALL', 'DUBOIS', 'MOREAU', 'LAURENT', 'GIRARD', 'ROUX', 'FOURNIER', 'MOREL'];
const OPERATIONS = [['Vidange moteur huile 5W30', 6990], ['Filtre à huile', 1450], ['Filtre à air', 2190], ['Plaquettes de frein avant', 8900], ['Disques de frein avant', 11800], ['Pneumatique 205/55 R16', 9600], ['Balais essuie-glace', 2400], ['Liquide de frein', 3500], ['Courroie de distribution', 31000], ['Batterie 70 Ah', 14500], ['Géométrie parallélisme', 7900], ['Recharge climatisation', 8900]];

const pad = (n, l = 2) => String(n).padStart(l, '0');
const fr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const euros = (c, sep = ',') => `${Math.floor(c / 100).toLocaleString('fr-FR').replace(/ /g, ' ')}${sep}${pad(c % 100)}`;
const kmFr = (k) => k.toLocaleString('fr-FR').replace(/ /g, ' ');

function generateur(r) {
  const choix = (t) => t[Math.floor(r() * t.length)];
  const entre = (a, b) => a + Math.floor(r() * (b - a + 1));
  const plaque = () => {
    let a;
    do a = choix(LETTRES) + choix(LETTRES); while (a === 'SS' || a === 'WW');
    return `${a}-${pad(entre(1, 999), 3)}-${choix(LETTRES)}${choix(LETTRES)}`;
  };
  const vin = (marque) => {
    let v = WMI[marque] ?? 'VF1';
    while (v.length < 11) v += choix(VIN_CARS);
    while (v.length < 17) v += String(entre(0, 9));
    return v;
  };
  const date = (a0 = 2019, a1 = 2026) => `${entre(a0, a1)}-${pad(entre(1, 12))}-${pad(entre(1, 28))}`;
  return { choix, entre, plaque, vin, date, r };
}

function style(g, police, taille) {
  return `
  body { margin: 0; background: #fff; font-family: '${police}', sans-serif; color: #141414; }
  .page { width: 1240px; min-height: 1754px; padding: ${g.entre(55, 90)}px ${g.entre(60, 95)}px; box-sizing: border-box; position: relative; font-size: ${taille}px; line-height: 1.45; }
  h1 { font-size: ${Math.round(taille * g.choix([1.5, 1.7, 1.9]))}px; margin: 0 0 8px; }
  h2 { font-size: ${Math.round(taille * 1.15)}px; margin: 22px 0 8px; border-bottom: 2px solid #333; padding-bottom: 3px; }
  .petit { font-size: ${Math.round(taille * 0.8)}px; color: #333; }
  .cadre { border: 2px solid #222; padding: 12px 18px; margin: 14px 0; }
  .ligne { display: flex; justify-content: space-between; gap: 30px; margin: 6px 0; }
  .mono { font-family: '${g.choix(MONO)}', monospace; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  td, th { border: 1px solid #666; padding: 6px 10px; text-align: left; }
  th { background: #e4e4e4; }
  .d { text-align: right; }
  .bandeau { background: ${g.choix(['#1c3d7a', '#2b2b2b', '#0e5e4f', '#7a1c1c'])}; color: #fff; padding: 14px 20px; margin-bottom: 24px; }
  .tampon { position: absolute; border: 4px solid ${g.choix(['#b22', '#c33', '#1d4fa8'])}; color: ${g.choix(['#b22', '#c33'])}; font-size: 30px; padding: 6px 14px; opacity: .5; font-weight: bold; }
  .plaque { display: inline-block; border: 2px solid #000; padding: 1px 10px; font-weight: bold; letter-spacing: 1px; }
  .grille { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 40px; }
`;
}

const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="page">${corps}</div></body></html>`;

function vehicule(g) {
  const [marque, modeles] = g.choix(MARQUES);
  return { marque, modele: g.choix(modeles), plaque: g.plaque(), vin: g.vin(marque) };
}

const libPlaque = (g) => g.choix(['Immatriculation', 'Immat.', 'N° d’immatriculation', 'Immatriculation du véhicule', 'Plaque']);
const libKm = (g) => g.choix(['Kilométrage', 'Km compteur', 'Kilométrage relevé', 'Compteur']);
const libVin = (g) => g.choix(['VIN', 'N° de série', 'N° de châssis', 'Numéro d’identification']);

const TYPES = {
  contravention(g) {
    const v = vehicule(g);
    const infraction = g.date(2024, 2026);
    const envoi = new Date(Date.parse(infraction) + g.entre(2, 12) * 864e5).toISOString().slice(0, 10);
    const [mi, fo, ma] = g.choix([[9000, 13500, 37500], [2200, 3500, 7500], [4500, 6800, 18000]]);
    const avecPlaqueEncadree = g.r() < 0.5;
    const corps = `
      <div class="bandeau">RÉPUBLIQUE FRANÇAISE · Centre de traitement des infractions (document fictif)</div>
      <h1>AVIS DE CONTRAVENTION</h1>
      <div class="petit">Infraction constatée par appareil de contrôle automatique</div>
      <div class="cadre">
        <div class="ligne"><span>N° de l’avis : ${g.entre(1000, 9999)} ${g.entre(1000, 9999)} ${g.entre(1000, 9999)}</span><span>Date d’envoi de l’avis : ${fr(envoi)}</span></div>
      </div>
      <h2>Le véhicule</h2>
      <div>${g.choix(['Immatriculation', 'Immatriculation du véhicule', 'N° d’immatriculation'])} : ${avecPlaqueEncadree ? `<span class="plaque mono">${v.plaque}</span>` : v.plaque}</div>
      <div>Marque : ${v.marque} &nbsp; Catégorie : VP</div>
      <h2>L’infraction</h2>
      <div>${g.choix(['Date et heure de l’infraction :', 'Infraction constatée le'])} ${fr(infraction)} à ${g.entre(6, 22)}h${pad(g.entre(0, 59))}</div>
      <div>Lieu : ${g.choix(['RN 165', 'A 84', 'D 773', 'RD 137'])}, commune de ${g.choix(VILLES)}</div>
      <div>Nature de l’infraction : ${g.choix(['excès de vitesse inférieur à 20 km/h', 'stationnement gênant', 'non-respect d’un feu rouge'])}</div>
      <h2>Montant à payer</h2>
      <table>
        <tr><th>Paiement</th><th class="d">Montant</th></tr>
        <tr><td>Amende forfaitaire minorée</td><td class="d">${euros(mi)} €</td></tr>
        <tr><td>Amende forfaitaire</td><td class="d">${euros(fo)} €</td></tr>
        <tr><td>Amende forfaitaire majorée</td><td class="d">${euros(ma)} €</td></tr>
      </table>
      <div style="margin-top:18px">Montant de l’amende forfaitaire : ${euros(fo)} €</div>
      <div class="petit" style="margin-top:24px">Vous pouvez payer ou contester dans un délai de 45 jours.</div>`;
    return { type: 'avis_contravention', corps, attendu: { plaque: v.plaque, date: infraction, montant: fo, marque: v.marque } };
  },
  carte_grise(g) {
    const v = vehicule(g);
    const b = g.date(2008, 2023);
    const i = g.date(2020, 2026);
    const lignes = [`A. ${v.plaque}`, `B. ${fr(b)}`, `C.1 ${g.choix(NOMS)} ${g.choix(['CAMILLE', 'ALEX', 'SAMI', 'NOA'])}`, `D.1 ${v.marque}`, `D.2 ${g.choix(['BH0A12', '5FHNS', 'XKC02'])}`, `D.3 ${v.modele}`, `E. ${v.vin}`, `I. ${fr(i)}`, `J.1 VP`, `P.3 ${g.choix(['ES', 'GO', 'EE', 'EL'])}`, `V.9 EURO${g.entre(4, 6)}`];
    const grille = g.r() < 0.5;
    const corps = `
      <div class="petit">RÉPUBLIQUE FRANÇAISE (spécimen fictif)</div>
      <h1>CERTIFICAT D’IMMATRICULATION</h1>
      <div class="cadre ${grille ? 'grille' : ''}" style="line-height:1.8">${lignes.map((l) => `<div>${l}</div>`).join('')}</div>`;
    return { type: 'carte_grise', corps, attendu: { plaque: v.plaque, vin: v.vin, date: b, marque: v.marque } };
  },
  facture(g) {
    const v = vehicule(g);
    const d = g.date(2020, 2026);
    const km = g.entre(8000, 240000);
    const ops = Array.from({ length: g.entre(2, 6) }, () => g.choix(OPERATIONS));
    const ht = ops.reduce((s, o) => s + o[1], 0);
    const tva = Math.round(ht * 0.2);
    const ttc = ht + tva;
    const garage = `${g.choix(['GARAGE', 'Garage', 'ATELIER', 'Centre Auto'])} ${g.choix(['DU PORT', 'Saint-Michel', 'des Lilas', 'MOREAU', 'de la Gare'])}`;
    const vinVisible = g.r() < 0.6;
    const corps = `
      <h1>${garage}</h1>
      <div class="petit">${g.entre(1, 90)} rue ${g.choix(['de Brest', 'Jean Jaurès', 'Pasteur'])}, ${g.entre(10, 95)}000 ${g.choix(VILLES)} · SIRET 000 000 000 00000 (fictif)</div>
      <h2>FACTURE N° F-${d.slice(0, 4)}-${pad(g.entre(1, 9999), 4)}</h2>
      <div class="ligne"><span>${g.choix(['Date', 'Date de facture', 'Date d’émission'])} : ${fr(d)}</span><span>Client : ${g.choix(NOMS)}</span></div>
      <div class="ligne"><span>Véhicule : ${v.marque} ${v.modele}</span><span>${libPlaque(g)} : ${v.plaque}</span></div>
      <div class="ligne"><span>${libKm(g)} : ${kmFr(km)} km</span>${vinVisible ? `<span>${libVin(g)} : ${v.vin}</span>` : '<span></span>'}</div>
      <table>
        <tr><th>Désignation</th><th class="d">Qté</th><th class="d">Montant HT</th></tr>
        ${ops.map((o) => `<tr><td>${o[0]}</td><td class="d">1</td><td class="d">${euros(o[1])}</td></tr>`).join('')}
      </table>
      <div class="ligne" style="margin-top:16px"><span>Total HT</span><span>${euros(ht)} €</span></div>
      <div class="ligne"><span>TVA 20 %</span><span>${euros(tva)} €</span></div>
      <div class="ligne"><strong>${g.choix(['Total TTC', 'Net à payer', 'Total à payer'])} : ${euros(ttc)} €</strong><span></span></div>
      ${g.r() < 0.5 ? `<div class="tampon" style="right:${g.entre(80, 300)}px; top:${g.entre(150, 400)}px; transform: rotate(${g.entre(-20, 20)}deg)">ACQUITTÉE</div>` : ''}`;
    return { type: 'facture', corps, attendu: { plaque: v.plaque, vin: vinVisible ? v.vin : null, date: d, montant: ttc, km } };
  },
  pv_ct(g) {
    const v = vehicule(g);
    const d = g.date(2021, 2026);
    const km = g.entre(20000, 250000);
    const favorable = g.r() < 0.6;
    const corps = `
      <h1>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h1>
      <div class="petit">Centre : ${g.choix(['Contrôle Auto', 'Sécuritest', 'Autosur'])} ${g.choix(VILLES)} (fictif) · agrément S${g.entre(100, 999)}</div>
      <div class="cadre">
        <div class="ligne"><span>Date du contrôle : ${fr(d)}</span><span>Nature : visite technique périodique</span></div>
        <div class="ligne"><span>Immatriculation : ${v.plaque}</span><span>${g.choix(['Kilométrage relevé', 'Kilométrage'])} : ${kmFr(km)} km</span></div>
        <div class="ligne"><span>N° d’identification : ${v.vin}</span><span>Marque : ${v.marque}</span></div>
      </div>
      <h2>Résultat : ${favorable ? 'Favorable' : 'Défavorable pour défaillances majeures (contre-visite)'}</h2>
      <div>${favorable ? 'Défaillances mineures' : 'Défaillances majeures'}</div>
      <div>1.2.1.b.2 Disque de frein avant gauche usé</div>
      <div>5.3.1.a.1 Amortisseur arrière droit, fuite légère</div>`;
    return { type: 'pv_ct', corps, attendu: { plaque: v.plaque, vin: v.vin, date: d, km } };
  },
  assurance(g) {
    const v = vehicule(g);
    const debut = `${g.entre(2023, 2026)}-${pad(g.entre(1, 12))}-01`;
    const fin = `${Number(debut.slice(0, 4)) + 1}-${debut.slice(5, 7)}-01`;
    const corps = `
      <h1>ATTESTATION D’ASSURANCE</h1>
      <div class="petit">Mémo véhicule assuré · document fictif</div>
      <div class="cadre">
        <div>Assureur : ${g.choix(['Mutuelle de l’Ouest', 'Assurances du Centre', 'Garantie Route'])} (fictive)</div>
        <div>N° de contrat : ${g.entre(10, 99)}A ${g.entre(1000, 9999)} ${g.entre(10, 99)}</div>
        <div>Période de validité : du ${fr(debut)} au ${fr(fin)}</div>
      </div>
      <div class="cadre">
        <div>Véhicule assuré : ${v.marque} ${v.modele}</div>
        <div>${libPlaque(g)} : ${v.plaque}</div>
        <div>Souscripteur : ${g.choix(NOMS)}</div>
      </div>`;
    return { type: 'attestation_assurance', corps, attendu: { plaque: v.plaque, date: debut } };
  },
  fps(g) {
    const v = vehicule(g);
    const d = g.date(2024, 2026);
    const [fo, mi] = g.choix([[3500, 2500], [6000, 4500], [2500, null], [4000, 3000]]);
    const ville = g.choix(VILLES);
    const corps = `
      <div class="bandeau">RÉPUBLIQUE FRANÇAISE · Ville de ${ville} (document fictif)</div>
      <h1>${g.choix(['AVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT', 'FORFAIT POST-STATIONNEMENT (FPS)', 'AVIS DE PAIEMENT – FPS'])}</h1>
      <div class="cadre">
        <div class="ligne"><span>N° de l’avis : ${g.entre(1000, 9999)} ${g.entre(1000, 9999)} ${g.entre(1000, 9999)} ${g.entre(1000, 9999)}</span><span>Zone ${g.choix(['rouge', 'verte', 'orange'])}</span></div>
        <div>Date et heure du constat : ${fr(d)} à ${g.entre(8, 19)}h${pad(g.entre(0, 59))}</div>
        <div>Lieu : ${g.entre(1, 80)} ${g.choix(['rue de la Monnaie', 'place du Marché', 'boulevard Jean Jaurès'])}</div>
      </div>
      <div>${libPlaque(g)} : ${v.plaque} &nbsp; Marque : ${v.marque}</div>
      <h2>Montant à régler</h2>
      <div>Montant du forfait de post-stationnement : ${euros(fo)} €</div>
      ${mi ? `<div>Montant minoré si paiement sous 72 h : ${euros(mi)} €</div>` : ''}
      <div class="petit" style="margin-top:24px">Vous êtes le titulaire du certificat d’immatriculation du véhicule : vous devez régler ce forfait,
      ou former un recours administratif préalable obligatoire dans un délai d’un mois.</div>`;
    return { type: 'avis_fps', corps, attendu: { plaque: v.plaque, date: d, montant: fo } };
  },
  /** Documents que l'application ne sait pas classer : ils doivent rester « non reconnus », jamais pris pour autre chose. */
  etranger(g) {
    const v = vehicule(g);
    const d = g.date(2023, 2026);
    const variante = g.choix(['banque', 'peage', 'cession', 'prospectus']);
    const corps = {
      banque: `
        <h1>${g.choix(['Banque du Littoral', 'Crédit de l’Ouest'])} (fictive)</h1>
        <div>Le ${fr(d)}</div>
        <div style="margin-top:20px">Objet : votre crédit automobile n° ${g.entre(100000, 999999)}</div>
        <div style="margin-top:20px">Madame, Monsieur,</div>
        <div>Afin de finaliser votre dossier, merci de nous transmettre une copie du certificat d’immatriculation
        de votre véhicule ${v.marque} immatriculé ${v.plaque}, ainsi qu’une attestation d’assurance en cours de validité.</div>
        <div style="margin-top:20px">Nous vous prions d’agréer nos salutations distinguées.</div>`,
      peage: `
        <div style="width:560px; margin:0 auto; text-align:center" class="mono">
          <h1>AUTOROUTE A${g.entre(10, 89)}</h1>
          <div>Gare de ${g.choix(VILLES)}</div>
          <div style="margin-top:20px">${fr(d)} ${g.entre(6, 22)}:${pad(g.entre(0, 59))}</div>
          <div>Classe 1</div>
          <div style="margin-top:14px; font-weight:bold">${euros(g.entre(180, 2400))} EUR</div>
          <div style="margin-top:20px">BONNE ROUTE</div>
        </div>`,
      cession: `
        <h1>DÉCLARATION DE CESSION D’UN VÉHICULE</h1>
        <div class="petit">Cerfa n° 15776 (reproduction fictive)</div>
        <div class="cadre">
          <div>Numéro d’immatriculation : ${v.plaque}</div>
          <div>Date de première immatriculation : ${fr(g.date(2008, 2020))}</div>
          <div>Marque : ${v.marque}</div>
          <div>Je soussigné(e) ${g.choix(NOMS)} déclare céder le véhicule ci-dessus le ${fr(d)}.</div>
        </div>
        <div>Le certificat d’immatriculation barré est remis à l’acquéreur.</div>`,
      prospectus: `
        <h1>${g.choix(['GARAGE DU PORT', 'AUTO SERVICES 29'])}</h1>
        <h2>Offre d’automne</h2>
        <div>Vidange + filtre à huile : ${euros(g.entre(5900, 12900))} €</div>
        <div>Contrôle technique : nous préparons votre véhicule !</div>
        <div>Pneus, freins, climatisation : devis gratuit sur rendez-vous.</div>
        <div style="margin-top:20px">Offre valable jusqu’au ${fr(d)}.</div>`,
    }[variante];
    const plaque = variante === 'banque' || variante === 'cession' ? v.plaque : null;
    return { type: 'inconnu', corps, attendu: { plaque } };
  },
  ticket(g) {
    const d = g.date(2023, 2026);
    const litres = g.entre(1500, 6000) / 100;
    const prix = g.entre(165, 199) / 100;
    const total = Math.round(litres * prix * 100);
    const carburant = g.choix(['GAZOLE', 'SP95-E10', 'SP98']);
    const corps = `
      <div style="width:560px; margin:0 auto; text-align:center" class="mono">
        <h1>STATION ${g.choix(['DU LAC', 'CENTRE', 'RN12'])}</h1>
        <div>${g.choix(VILLES)}</div>
        <div style="margin-top:30px">${fr(d)} ${g.entre(6, 22)}:${pad(g.entre(0, 59))}</div>
        <div style="margin-top:20px; text-align:left">
          <div>POMPE ${g.entre(1, 12)} ${carburant}</div>
          <div>VOLUME ${litres.toFixed(2).replace('.', ',')} L</div>
          <div>PRIX/L ${prix.toFixed(3).replace('.', ',')} EUR</div>
          <div style="margin-top:14px; font-weight:bold">TOTAL ${euros(total)} EUR</div>
        </div>
        <div style="margin-top:30px">MERCI DE VOTRE VISITE</div>
      </div>`;
    return { type: 'ticket_energie', corps, attendu: { date: d, montant: total } };
  },
};

/** n documents par type, avec police, taille de texte et libellés variés. */
export function corpus(n = 6, graine = 2026) {
  const docs = [];
  for (const [nom, fabrique] of Object.entries(TYPES)) {
    for (let i = 0; i < n; i++) {
      const g = generateur(aleatoire(graine * 1000 + i * 37 + nom.length * 7919));
      const police = g.choix(POLICES);
      const taille = g.choix([18, 20, 22, 24, 26]);
      const d = fabrique(g);
      docs.push({ id: `${nom}-${i}`, type: d.type, attendu: d.attendu, police, taille, html: page(style(g, police, taille), d.corps) });
    }
  }
  return docs;
}
