// Documents fictifs (données inventées) rendus en HTML, puis photographiés « à la main » par degrader.py.
// Chaque document porte les valeurs attendues, vérifiées par tests/photos.test.ts.

const style = `
  body { margin: 0; background: #fff; font-family: 'DejaVu Sans', Arial, sans-serif; color: #111; }
  .page { width: 1240px; min-height: 1754px; padding: 70px 80px; box-sizing: border-box; position: relative; }
  h1 { font-size: 40px; margin: 0 0 8px; letter-spacing: 1px; }
  h2 { font-size: 26px; margin: 28px 0 10px; border-bottom: 2px solid #333; padding-bottom: 4px; }
  .petit { font-size: 19px; color: #333; }
  .cadre { border: 3px solid #222; padding: 18px 22px; margin: 18px 0; }
  .ligne { display: flex; justify-content: space-between; font-size: 25px; margin: 10px 0; }
  .champ { font-size: 26px; margin: 12px 0; }
  .plaque { display: inline-block; border: 3px solid #000; padding: 4px 18px; font-family: 'DejaVu Sans Mono', monospace; font-weight: bold; font-size: 34px; letter-spacing: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 23px; margin-top: 12px; }
  td, th { border: 1px solid #555; padding: 9px 12px; text-align: left; }
  th { background: #e6e6e6; }
  .droite { text-align: right; }
  .bandeau { background: #1c3d7a; color: #fff; padding: 18px 24px; margin: -70px -80px 30px; font-size: 22px; }
  .tampon { position: absolute; right: 120px; top: 260px; border: 4px solid #b22; color: #b22; transform: rotate(-12deg); font-size: 30px; padding: 8px 16px; opacity: .55; }
  .mrz { font-family: 'DejaVu Sans Mono', monospace; font-size: 24px; letter-spacing: 3px; margin-top: 40px; }
`;

const page = (corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${style}</style></head><body><div class="page">${corps}</div></body></html>`;

export const DOCUMENTS = [
  {
    id: 'contravention',
    attendu: { plaque: 'FG-417-RM', date: '2026-10-03', montant: 13500, marque: 'PEUGEOT' },
    html: page(`
      <div class="bandeau">RÉPUBLIQUE FRANÇAISE · Centre de traitement des infractions (document fictif)</div>
      <h1>AVIS DE CONTRAVENTION</h1>
      <div class="petit">Infraction constatée par appareil de contrôle automatique</div>
      <div class="cadre">
        <div class="ligne"><span>N° de l'avis :</span><strong>2026 4471 0938 5521</strong></div>
        <div class="ligne"><span>Date de l'avis :</span><strong>09/10/2026</strong></div>
      </div>
      <h2>Le véhicule</h2>
      <div class="champ">Immatriculation du véhicule : <span class="plaque">FG-417-RM</span></div>
      <div class="champ">Marque : PEUGEOT &nbsp;&nbsp; Catégorie : VP</div>
      <h2>L'infraction</h2>
      <div class="champ">Date et heure de l'infraction : 03/10/2026 à 14h32</div>
      <div class="champ">Lieu : RN 165, commune de Vannes (56), sens Nantes vers Lorient</div>
      <div class="champ">Nature : excès de vitesse inférieur à 20 km/h, vitesse limite autorisée 90 km/h</div>
      <div class="champ">Vitesse retenue : 98 km/h</div>
      <h2>Montant à payer</h2>
      <table>
        <tr><th>Paiement</th><th>Délai</th><th class="droite">Montant</th></tr>
        <tr><td>Amende forfaitaire minorée</td><td>sous 15 jours</td><td class="droite">90,00 €</td></tr>
        <tr><td>Amende forfaitaire</td><td>sous 45 jours</td><td class="droite">135,00 €</td></tr>
        <tr><td>Amende forfaitaire majorée</td><td>au-delà</td><td class="droite">375,00 €</td></tr>
      </table>
      <div class="champ" style="margin-top:24px">Montant de l'amende forfaitaire : 135,00 €</div>
      <div class="petit" style="margin-top:30px">Vous pouvez payer ou contester dans un délai de 45 jours à compter de la date d'envoi de cet avis.</div>
      <div class="mrz">AC&lt;&lt;20264471093855210&lt;&lt;FG417RM&lt;&lt;&lt;</div>
    `),
  },
  {
    id: 'carte-grise',
    attendu: { plaque: 'GH-482-KT', vin: 'VF1RJA00268123457', date: '2017-03-15', marque: 'RENAULT' },
    html: page(`
      <div class="petit">RÉPUBLIQUE FRANÇAISE (spécimen fictif)</div>
      <h1>CERTIFICAT D'IMMATRICULATION</h1>
      <div class="cadre" style="font-size:28px; line-height:1.9">
        <div>A. GH-482-KT</div>
        <div>B. 15/03/2017</div>
        <div>C.1 MARTIN CAMILLE</div>
        <div>C.3 12 RUE DES LILAS 35000 RENNES</div>
        <div>D.1 RENAULT</div>
        <div>D.2 BH0A12</div>
        <div>D.3 CLIO</div>
        <div>E. VF1RJA00268123457</div>
        <div>F.1 1600 &nbsp;&nbsp; F.2 1600 &nbsp;&nbsp; G 1270</div>
        <div>I. 02/09/2021</div>
        <div>J.1 VP &nbsp;&nbsp; P.1 1197 &nbsp;&nbsp; P.3 ES</div>
        <div>V.9 EURO6</div>
      </div>
      <div class="mrz">CRFRGH482KT&lt;&lt;&lt;VF1RJA00268123457&lt;&lt;&lt;</div>
    `),
  },
  {
    id: 'facture',
    attendu: { plaque: 'EK-209-PD', km: 87452, date: '2026-06-18', montant: 41286 },
    html: page(`
      <h1>GARAGE DU PORT</h1>
      <div class="petit">14 quai Est, 29200 Brest · SIRET 000 000 000 00000 (fictif)</div>
      <h2>FACTURE N° F-2026-0612</h2>
      <div class="ligne"><span>Date : 18/06/2026</span><span>Client : M. LE GALL</span></div>
      <div class="ligne"><span>Véhicule : CITROEN C3</span><span>Immat. : EK-209-PD</span></div>
      <div class="ligne"><span>Kilométrage : 87 452 km</span><span>VIN : VF7SXHMZ6KT512344</span></div>
      <table>
        <tr><th>Désignation</th><th class="droite">Qté</th><th class="droite">Montant HT</th></tr>
        <tr><td>Vidange moteur huile 5W30</td><td class="droite">1</td><td class="droite">69,90</td></tr>
        <tr><td>Filtre à huile</td><td class="droite">1</td><td class="droite">14,50</td></tr>
        <tr><td>Plaquettes de frein avant</td><td class="droite">1</td><td class="droite">89,00</td></tr>
        <tr><td>Disques de frein avant</td><td class="droite">2</td><td class="droite">118,00</td></tr>
        <tr><td>Main-d'œuvre</td><td class="droite">1,5 h</td><td class="droite">52,65</td></tr>
      </table>
      <div class="ligne" style="margin-top:24px"><span>Total HT</span><span>344,05 €</span></div>
      <div class="ligne"><span>TVA 20 %</span><span>68,81 €</span></div>
      <div class="ligne"><strong>Total TTC : 412,86 €</strong><span></span></div>
      <div class="champ">Recommandation : remplacer les pneus arrière d'ici 5 000 km</div>
      <div class="tampon">ACQUITTÉE</div>
    `),
  },
  {
    id: 'controle-technique',
    attendu: { plaque: 'DX-731-LB', km: 132880, date: '2026-04-22' },
    html: page(`
      <h1>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h1>
      <div class="petit">Centre : Contrôle Auto Saint-Malo (fictif) · agrément S000</div>
      <div class="cadre">
        <div class="ligne"><span>Date du contrôle : 22/04/2026</span><span>Nature : visite technique périodique</span></div>
        <div class="ligne"><span>Immatriculation : DX-731-LB</span><span>Kilométrage relevé : 132 880 km</span></div>
        <div class="ligne"><span>N° d'identification : VF3LCYHZPHS024681</span><span>Marque : PEUGEOT</span></div>
      </div>
      <h2>Résultat : Favorable</h2>
      <div class="champ">Défaillances mineures</div>
      <div class="champ">1.1.13.a.1 Liquide de frein : niveau proche du minimum</div>
      <div class="champ">5.3.1.a.1 Amortisseur arrière droit, fuite légère</div>
      <div class="champ" style="margin-top:30px">Prochaine visite avant le 22/04/2028</div>
    `),
  },
  {
    id: 'assurance',
    attendu: { plaque: 'BN-064-ZC', date: '2026-01-01' },
    html: page(`
      <h1>ATTESTATION D'ASSURANCE</h1>
      <div class="petit">Mémo véhicule assuré · document fictif</div>
      <div class="cadre">
        <div class="champ">Assureur : Mutuelle de l'Ouest (fictive)</div>
        <div class="champ">N° de contrat : 77A 4410 92</div>
        <div class="champ">Période de validité : du 01/01/2026 au 31/12/2026</div>
      </div>
      <div class="cadre">
        <div class="champ">Véhicule assuré : TOYOTA YARIS</div>
        <div class="champ">Immatriculation : BN-064-ZC</div>
        <div class="champ">Souscripteur : DUPONT A.</div>
      </div>
    `),
  },
  {
    id: 'ancienne-plaque',
    attendu: { plaque: '3456 RS 29', date: '2008-05-14' },
    html: page(`
      <h1>FACTURE</h1>
      <div class="petit">Atelier Kerbrat · Quimper (fictif)</div>
      <div class="ligne" style="margin-top:30px"><span>Date : 14/05/2008</span><span>N° 2208</span></div>
      <div class="champ">Véhicule : RENAULT 19 immatriculé 3456 RS 29</div>
      <div class="champ">Kilométrage : 154 300 km</div>
      <table>
        <tr><th>Désignation</th><th class="droite">Montant</th></tr>
        <tr><td>Courroie de distribution</td><td class="droite">310,00</td></tr>
        <tr><td>Pompe à eau</td><td class="droite">95,00</td></tr>
      </table>
      <div class="ligne" style="margin-top:24px"><strong>Total TTC : 485,00 €</strong><span></span></div>
    `),
  },
];
