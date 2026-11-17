// Captures d'écran de téléphone (« Partager » depuis une appli, un courriel ou un SMS) : barre d'état du téléphone (heure,
// batterie en %, réseau), en-têtes d'appli, bulles de messages. L'heure et la batterie ne sont ni un montant ni un
// kilométrage ; un rappel, un rendez-vous ou une relance ne sont pas une intervention faite ; un SMS ou un courriel qui
// cite un montant ne sont pas une facture. Garages, personnes et plaques inventés.

const css = (sombre) => `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; background: ${sombre ? '#000' : '#f2f2f7'}; color: ${sombre ? '#f2f2f2' : '#111'}; width: 100%; min-height: 100vh; }
  .etat { display: flex; justify-content: space-between; padding: 10px 22px 6px; font-weight: 600; font-size: 15px; }
  .entete { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid ${sombre ? '#333' : '#d8d8de'}; background: ${sombre ? '#111' : '#fff'}; }
  .entete b { font-size: 17px; } .entete small { display: block; color: #888; font-size: 12px; font-weight: 400; }
  .rond { width: 36px; height: 36px; border-radius: 50%; background: #6a7fd6; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; }
  .fil { padding: 14px 12px; display: flex; flex-direction: column; gap: 10px; }
  .jour { text-align: center; color: #888; font-size: 12px; }
  .bulle { max-width: 82%; padding: 9px 12px; border-radius: 18px; font-size: 15px; line-height: 1.35; background: ${sombre ? '#262629' : '#e5e5ea'}; }
  .moi { align-self: flex-end; background: #0a84ff; color: #fff; }
  .carte { background: ${sombre ? '#1c1c1e' : '#fff'}; margin: 12px; border-radius: 14px; padding: 14px; font-size: 15px; line-height: 1.45; }
  .carte h2 { font-size: 18px; margin-bottom: 6px; } .gris { color: #888; font-size: 13px; }
  .ligne { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid ${sombre ? '#2c2c2e' : '#eee'}; }
  .bouton { display: block; text-align: center; background: #0a84ff; color: #fff; border-radius: 10px; padding: 11px; margin-top: 12px; font-weight: 600; }
  .barre { position: fixed; bottom: 0; left: 0; right: 0; display: flex; justify-content: space-around; padding: 10px 0 24px; background: ${sombre ? '#111' : '#fff'}; border-top: 1px solid ${sombre ? '#333' : '#ddd'}; font-size: 11px; color: #888; }
  .pdf { background: #525659; padding: 10px; min-height: 100vh; } .feuille { background: #fff; color: #111; padding: 16px; font-family: Arial, sans-serif; font-size: 11px; line-height: 1.4; }
  .feuille table { width: 100%; border-collapse: collapse; margin: 8px 0; } .feuille td, .feuille th { border-bottom: 1px solid #ccc; padding: 3px 2px; text-align: left; }
  .feuille .d { text-align: right; } .outils { display: flex; justify-content: space-between; color: #fff; padding: 8px 12px; background: #323639; font-size: 14px; }
`;
const etat = (heure, batterie) => `<div class="etat"><span>${heure}</span><span>5G  ${batterie} %</span></div>`;
const page = (corps, sombre = false) => `<!doctype html><html><head><meta charset="utf-8"><style>${css(sombre)}</style></head><body>${corps}</body></html>`;
const sms = (expediteur, jour, bulles, heure, batterie, sombre) => page(`${etat(heure, batterie)}
  <div class="entete"><div class="rond">${expediteur[0]}</div><div><b>${expediteur}</b><small>SMS</small></div></div>
  <div class="fil"><div class="jour">${jour}</div>${bulles.map(([texte, moi]) => `<div class="bulle${moi ? ' moi' : ''}">${texte}</div>`).join('')}</div>`, sombre);

const DOCS = [
  {
    // Un rappel de contrôle technique par SMS : une échéance annoncée, pas un procès-verbal.
    id: 'cap-sms-rappel-ct', type: 'inconnu', attendu: { plaque: 'FR-218-KD' },
    html: sms('AUTOBILAN', "Aujourd'hui 09:12", [
      ['AUTOBILAN CENTRE DES LILAS : le contrôle technique de votre véhicule FR-218-KD arrive à échéance le 14/12/2026. Prenez rendez-vous au 02 00 00 00 00 ou sur notre site. STOP 36111'],
    ], '09:14', 87),
  },
  {
    // Rendez-vous pris pour une vidange : elle n'est pas faite, la date est à venir.
    id: 'cap-sms-rendez-vous', type: 'inconnu', attendu: { operations: '' },
    html: sms('Garage Martin', 'Lun. 16 nov.', [
      ['Bonjour, je voudrais un rendez-vous pour la vidange de la Clio, elle est à 74 300 km.', true],
      ['Bonjour, c\'est noté : rendez-vous confirmé le 23/11/2026 à 8h30 pour vidange + filtre à huile. Prévoir 1 h. Garage Martin (fictif)'],
      ['Parfait merci', true],
    ], '18:47', 42),
  },
  {
    // Le garage prévient que la voiture est prête : un montant, mais pas une facture.
    id: 'cap-sms-vehicule-pret', type: 'inconnu', attendu: { plaque: 'EK-604-BT', operations: '' },
    html: sms('Garage du Pont', 'Hier 16:20', [
      ['Garage du Pont (fictif) : votre véhicule EK-604-BT est prêt. Montant des travaux : 245,60 € TTC. Ouvert jusqu\'à 19h. Merci de votre confiance.'],
      ['Super, je passe vers 18h', true],
    ], '16:22', 64, true),
  },
  {
    // Relance commerciale : cite la dernière vidange et le kilométrage d'alors, rien n'est fait ce jour.
    id: 'cap-courriel-relance', type: 'inconnu', attendu: { operations: '' },
    html: page(`${etat('11:05', 73)}
      <div class="entete"><div class="rond">N</div><div><b>Norauto Bellevue (fictif)</b><small>à moi · 10:58</small></div></div>
      <div class="carte"><h2>Il est temps de penser à votre entretien</h2>
      <p>Bonjour,</p><p>Votre dernière vidange date du 12/03/2025, à 58 000 km. Le constructeur recommande un entretien tous les 15 000 km ou tous les ans.</p>
      <p>Profitez de -20 % sur le forfait vidange jusqu'au 30/11/2026.</p><div class="bouton">Prendre rendez-vous</div>
      <p class="gris" style="margin-top:10px">Vous recevez ce message car vous êtes client. Se désabonner.</p></div>`),
  },
  {
    // Facture PDF ouverte sur le téléphone puis capturée : barre d'état, barre d'outils de la visionneuse.
    id: 'cap-facture-pdf', type: 'facture',
    attendu: { plaque: 'GH-127-RS', date: '2026-10-03', montant: 18990, km: 74320, operations: 'filtre_huile+vidange' },
    html: page(`${etat('14:32', 91)}<div class="outils"><span>‹ Retour</span><span>Facture_GA-26-1187.pdf</span><span>1/1</span></div>
      <div class="pdf"><div class="feuille">
      <b style="font-size:14px">GARAGE DES ACACIAS (fictif)</b><br>12 rue des Acacias - 44000 NANTES<br><br>
      <b style="font-size:13px">FACTURE N° GA-26-1187</b> du 03/10/2026<br>
      Véhicule : PEUGEOT 308 - Immatriculation GH-127-RS - Kilométrage 74 320 km
      <table><tr><th>Désignation</th><th class="d">Qté</th><th class="d">Montant HT</th></tr>
      <tr><td>Vidange huile moteur 5W30 (4,5 L)</td><td class="d">1</td><td class="d">89,50</td></tr>
      <tr><td>Filtre à huile</td><td class="d">1</td><td class="d">14,90</td></tr>
      <tr><td>Main d'œuvre</td><td class="d">1</td><td class="d">53,85</td></tr></table>
      <div style="text-align:right">Total HT 158,25 €<br>TVA 20 % 31,65 €<br><b>Total TTC 189,90 €</b></div>
      <br>Prochaine vidange conseillée à 89 000 km.</div></div>`),
  },
  {
    // Historique d'entretien dans l'appli d'un réseau : liste datée, la dernière ligne est la plus récente en haut.
    id: 'cap-appli-historique', type: 'carnet_entretien',
    attendu: { km: 61204, operations: 'vidange' },
    html: page(`${etat('20:11', 55)}
      <div class="entete"><div><b>Mon véhicule</b><small>Renault Captur</small></div></div>
      <div class="carte"><h2>Historique d'entretien</h2>
      <div class="ligne"><span>08/09/2026<br><span class="gris">Vidange + filtre à huile</span></span><span>61 204 km</span></div>
      <div class="ligne"><span>14/03/2026<br><span class="gris">Pneus avant</span></span><span>54 870 km</span></div>
      <div class="ligne"><span>02/09/2025<br><span class="gris">Révision constructeur</span></span><span>45 112 km</span></div>
      <p class="gris" style="margin-top:8px">Prochain entretien conseillé : 09/2027 ou 76 000 km</p></div>
      <div class="barre"><span>Accueil</span><span>Rendez-vous</span><span>Véhicule</span><span>Compte</span></div>`),
  },
  {
    // Confirmation de rendez-vous en ligne pour un contrôle technique : une date à venir, pas un résultat.
    id: 'cap-rdv-ct-en-ligne', type: 'inconnu', attendu: { plaque: 'DA-950-LM' },
    html: page(`${etat('07:58', 100)}
      <div class="carte"><h2>Rendez-vous confirmé</h2>
      <p>Contrôle technique périodique</p><p><b>Mardi 01/12/2026 à 10:15</b></p>
      <p>Centre Sécuritest des Quais (fictif)<br>8 quai Ouest, 33000 Bordeaux</p>
      <div class="ligne"><span>Véhicule</span><span>DA-950-LM</span></div>
      <div class="ligne"><span>Prix</span><span>78,00 €</span></div>
      <div class="ligne"><span>Paiement</span><span>sur place</span></div>
      <div class="bouton">Ajouter au calendrier</div><p class="gris" style="margin-top:8px">Annulation gratuite jusqu'à 24 h avant.</p></div>`, true),
  },
  {
    // Ticket de recharge reçu par courriel : il dit l'énergie et le prix ; la batterie du téléphone n'est pas un kWh.
    id: 'cap-courriel-recharge', type: 'ticket_energie',
    attendu: { date: '2026-11-02', montant: 1861 },
    html: page(`${etat('12:40', 23)}
      <div class="entete"><div class="rond">E</div><div><b>Electra Charge (fictif)</b><small>à moi · 02/11/2026</small></div></div>
      <div class="carte"><h2>Votre reçu de recharge</h2>
      <div class="ligne"><span>Date</span><span>02/11/2026 11:52</span></div>
      <div class="ligne"><span>Station</span><span>Aire de la Briqueterie</span></div>
      <div class="ligne"><span>Énergie délivrée</span><span>42,3 kWh</span></div>
      <div class="ligne"><span>Durée</span><span>00:31:12</span></div>
      <div class="ligne"><span>Prix unitaire</span><span>0,44 €/kWh</span></div>
      <div class="ligne"><b>Total TTC</b><b>18,61 €</b></div>
      <p class="gris" style="margin-top:8px">Dont TVA 20 % : 3,10 €</p></div>`),
  },
];

export function corpusCaptures() { return DOCS; }
