import { nomEcheance } from '../delai';
import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CalendarPlus, Car, CheckCircle2, ChevronDown, Zap, Clock, Fuel, Gauge, Inbox, ListChecks, Lock, Undo2, Wallet } from 'lucide-react';
import { api, APPAREIL, enDemo, LOCAL, dateFr, euros, kmFr, type Action, type TableauDeBord, type Vehicule } from '../api';
import { BlocCritair } from '../composants/Critair';
import { BlocAssurance } from '../composants/BlocAssurance';
import { useApp } from '../contexte';
import { useModules } from '../modules';
import { Courbe } from '../composants/graphiques';
import { Delai } from '../composants/communs';
import { CarteAction } from '../composants/CarteAction';
import { CarteEssentiel } from '../composants/CarteEssentiel';
import { InviteInstaller } from '../composants/InviteInstaller';
import { RappelSauvegarde } from '../composants/RappelSauvegarde';
import { CartePenseBetes } from '../composants/CartePenseBetes';
import { demanderReleveCompteur } from '../releveCompteur';

export function PageCockpit({ vehiculeId, aller, vehicule, plusieurs = false }: { vehiculeId: string; aller: (page: string) => void; vehicule?: Vehicule; plusieurs?: boolean }) {
  const { version, rafraichir, notifier } = useApp();
  const { actif, profil } = useModules();
  const [d, setD] = useState<TableauDeBord | null>(null);
  // La voiture affichée est toujours celle des réponses : au changement de voiture, l'ancien tableau disparaît et une réponse tardive est ignorée.
  const [pour, setPour] = useState(vehiculeId);
  useEffect(() => {
    let perime = false;
    api.cockpit(vehiculeId).then((r) => { if (!perime) { setD(r); setPour(vehiculeId); } }).catch(() => { if (!perime) setD(null); });
    return () => { perime = true; };
  }, [vehiculeId, version]);
  if (!d || pour !== vehiculeId) return <div className="vide chargement" role="status">Chargement…</div>;


  const k = d.kilometrage;
  const releves = k.releves.map((r) => ({ x: Date.parse(r.date), y: r.km, etiquette: `${dateFr(r.date)} : ${kmFr(r.km)}` }));
  // Un relevé de plus de trois mois n'est plus « le compteur » : la tuile dit son âge, pour ne pas faire passer un vieux chiffre pour celui du jour.
  const ageJours = k.dernier?.ageJours ?? 0;
  const ageReleve = ageJours > 90 ? `il y a ${ageJours < 700 ? `${Math.round(ageJours / 30.4)} mois` : `${Math.round(ageJours / 365)} ans`} · ` : '';
  // Au-delà d'une semaine (chez qui roule beaucoup, c'est déjà 1 000 km), la tuile donne le compteur estimé d'après le rythme (le même que pour les rappels), dit comme tel.
  const kmEstime = k.dernier && ageJours > 7 && d.essentiel?.kmPropose && !d.essentiel.kmSur && d.essentiel.kmPropose > k.dernier.km ? Math.round(d.essentiel.kmPropose / 100) * 100 : null;
  const prochaineBrute = d.echeances.find((e) => e.joursRestants >= 0) ?? d.echeances[0];
  // La tuile « Échéance » ne redit pas une ligne de « L'essentiel », juste en dessous (« mars 2027 · Vidange », puis « Vidange · mars 2027 ») :
  // le compteur prend alors toute la largeur.
  const plat = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const prochaine = prochaineBrute && d.essentiel?.lignes.some((l) => plat(nomEcheance(prochaineBrute.libelle)).startsWith(plat(l.libelle))) ? undefined : prochaineBrute;
  const conso = d.energie.consommation[0];

  const nom = vehicule ? [vehicule.marque, vehicule.modele].filter(Boolean).join(' ') || 'Ma voiture' : null;
  // La confirmation du véhicule a sa propre carte (avec le bouton) : pas de seconde carte qui dit la même chose.
  // Ce que la carte « L'essentiel » dit déjà n'est pas répété en carte d'action ni dans les échéances,
  // sauf ce qui touche à la sécurité ou dont la date est dépassée : cela mérite d'être dit deux fois.
  const essentielAffiche = d.confirme && !!d.essentiel && d.usage !== 'etude';
  // Un entretien essentiel en retard passe avant la prochaine date à venir : la tuile ne doit pas rassurer à tort.
  // S'il y en a plusieurs, la sécurité d'abord (pneus, freins), puis l'obligation (contrôle technique), puis la vidange : le même ordre que « À faire en premier ».
  const ordreRetard = ['pneus', 'plaquettes', 'ct', 'vidange'];
  // Quand « À faire en premier » désigne déjà l'un d'eux (un contrôle technique périmé, obligation légale), la tuile dit le même : deux urgences différentes l'une sous l'autre se contrediraient.
  const clePremier = ([[/^ct-/, 'ct'], [/^pneus-/, 'pneus'], [/^freins-plaquettes/, 'plaquettes'], [/^entretien-vidange/, 'vidange']] as const).find(([r]) => r.test(d.prioritaire?.id ?? ''))?.[1];
  const rang = (cle: string) => (cle === clePremier ? -1 : ordreRetard.indexOf(cle));
  const enRetard = essentielAffiche ? d.essentiel!.lignes.filter((l) => l.statut === 'depasse').sort((a, b) => rang(a.cle) - rang(b.cle))[0] : undefined;
  // Gros rouleur : une échéance proche au kilométrage (« dans 800 km ») arrive avant la prochaine date ; la tuile la montre.
  // Une usure mesurée « à changer », un contrôle conseillé déjà passé ou ce qui tombe dans le mois passent aussi avant une échéance datée lointaine : c'est l'urgence.
  // Le contrôle technique d'abord (obligation légale) : un premier contrôle dont la date est passée (« déjà passé ? ») passe avant un contrôle conseillé.
  const bientotKmSeul = essentielAffiche && !enRetard ? d.essentiel!.lignes.filter((l) => l.statut === 'bientot' && !l.sansReponse && (/ km$/.test(l.restant ?? '') || /^À changer/.test(l.quand) || /^repère dépassé de/.test(l.restant ?? '') || (l.cle === 'ct' && l.restant === 'déjà passé ?') || (typeof l.joursEstimes === 'number' && l.joursEstimes <= 31))).sort((a, b) => Number(b.cle === 'ct') - Number(a.cle === 'ct'))[0] : undefined;
  // Une autre ligne « bientôt » qui arrive avant (vidange due ce mois-ci, pneus dans 30 jours) : c'est elle que la tuile met en avant.
  const avant = bientotKmSeul && typeof bientotKmSeul.joursEstimes === 'number'
    ? d.essentiel!.lignes.filter((l) => l !== bientotKmSeul && l.statut === 'bientot' && !l.sansReponse && typeof l.joursEstimes === 'number' && l.joursEstimes < bientotKmSeul.joursEstimes!).sort((a, b) => a.joursEstimes! - b.joursEstimes!)[0]
    : undefined;
  // « À faire en premier » désigne déjà l'un des quatre (contre-visite à passer, obligation légale) : la tuile dit le même, pas une autre urgence.
  const premierBientot = bientotKmSeul && clePremier ? d.essentiel!.lignes.find((l) => l.cle === clePremier && l.statut === 'bientot' && !l.sansReponse) : undefined;
  // …sauf si une autre ligne arrive nettement avant (vidange « maintenant, d'après votre rythme » face à un contrôle dans 55 jours).
  const autreAvant = avant ?? bientotKmSeul;
  // Un simple contrôle conseillé (repère dépassé) ne passe jamais devant une contre-visite ou un contrôle technique.
  const plusTot = !!premierBientot && !!autreAvant && autreAvant !== premierBientot && !(premierBientot.cle === 'ct' && /^repère dépassé|prochaine révision/.test(autreAvant.restant ?? '')) && typeof autreAvant.joursEstimes === 'number' && typeof premierBientot.joursEstimes === 'number' && autreAvant.joursEstimes + 14 < premierBientot.joursEstimes;
  const bientotKm = (plusTot ? undefined : premierBientot) ?? avant ?? bientotKmSeul;
  // Un contrôle technique en retard (ou une contre-visite) que la tuile du haut dit déjà : une seule fois sur l'accueil, pas en plus dans « À faire en premier ».
  const tuileCt = (enRetard ?? bientotKm)?.cle === 'ct';
  const dejaDit = (a: Action) => essentielAffiche && ((/^(pneus-surveiller|entretien-vidange|freins-plaquettes-|ct-periodique$|ct-premier$|ajouter-pv-ct$)/.test(a.id) && a.gravite !== 'securite' && !(a.joursRestants !== undefined && a.joursRestants < 0)) || (tuileCt && /^ct-/.test(a.id)));
  // Une amende est dite une seule fois : la carte « Contraventions » (montant, dates, boutons) prend la place de la carte d'action qui la résumait.
  // Les contraventions ne sont plus suivies (Ben, 17/11/2026) : un ancien avis enregistré ne s'affiche plus.
  const amendes = true;
  // Tant qu'un des quatre entretiens est à faire ou en retard, le relevé du compteur ne prend pas la carte « À faire en premier » : la tuile du haut le propose déjà.
  const entretienPresse = essentielAffiche && d.essentiel!.lignes.some((l) => (l.statut === 'depasse' || l.statut === 'bientot') && !l.sansReponse);
  const utile = (a: Action) => a.id !== 'confirmer-vehicule' && !(entretienPresse && a.id === 'kilometrage') && !dejaDit(a) && !(amendes && a.id.startsWith('contravention-'));
  // De même, la carte « Contraventions », juste au-dessus, donne déjà chaque montant avec sa date limite.
  const echeances = d.echeances
    .filter((e) => !essentielAffiche || !/^(Validité du contrôle technique|Contre-visite|Prochain contrôle technique|Premier contrôle technique|Vidange|Faire contrôler les (pneus|plaquettes))/.test(e.libelle))
    .filter((e) => !/^Amende /.test(e.libelle))
    // Un rappel noté (« liquide de refroidissement en mars ») est déjà dans « Autres rappels », avec son bouton « Fait ».
    .filter((e) => !/^Note : /.test(e.libelle));
  const ctAMontrer = d.ct && (!essentielAffiche || d.ct.resultat !== 'favorable') ? d.ct : null;
  // Contrôle donné au mois (« mai 2025 ») : redit au mois, jamais comme le 1er.
  const ctLigne = d.essentiel?.lignes.find((l) => l.cle === 'ct');
  const ctAuMois = !!ctAMontrer && ((!!ctLigne?.dernierAuMois && ctLigne.dernierControle === ctAMontrer.date) || (!!ctAMontrer.periodiqueAuMois && !ctAMontrer.contreVisite));
  // Mode simple : un papier qui manque (attestation, carte grise) ne prend jamais la grande carte « à faire en premier » ;
  // il attend, replié, dans « autres choses à voir ». La place est à ce qui est à faire sur la voiture.
  // Mode simple : un papier manquant ou un compteur jamais indiqué (la tuile du haut le propose déjà) ne prend pas la grande carte.
  const papierManquant = (a: Action) => profil === 'simple' && LOCAL && (/^ajouter-/.test(a.id) || (a.id === 'kilometrage' && !k.dernier));
  // Planche du 17/11 : en mode simple, l'accueil est la liste des rendez-vous ; une carte d'action ne s'y ajoute que pour la sécurité ou un retard.
  const pressant = (a: Action) => !(profil === 'simple' && LOCAL && essentielAffiche) || a.gravite === 'securite' || (a.joursRestants !== undefined && a.joursRestants < 0);
  const [prioritaire, ...suivantes] = [d.prioritaire, ...d.suivantes].filter((a): a is Action => !!a && utile(a) && !papierManquant(a) && pressant(a));
  const autres = [...[d.prioritaire, ...d.suivantes].filter((a): a is Action => !!a && utile(a) && (papierManquant(a) || !pressant(a))), ...d.autres.filter(utile)];
  const aVoir = [...suivantes, ...autres];
  return (
    <div className="pile">
      {nom && (
        <div className="carte-voiture montre-barre">
          <div className="carte-voiture-haut">
            <span className="carte-voiture-icone">{vehicule?.energie === 'EL' ? <Zap size={22} /> : <Car size={22} />}</span>
            <div style={{ minWidth: 0 }}>
              <div className="carte-voiture-nom">{nom}</div>
              {vehicule?.plaque && <span className="plaque">{vehicule.plaque}</span>}
            </div>
          </div>
          <div className={`carte-voiture-chiffres${actif('couts') ? '' : ' deux'}`}>
            <button type="button" className={`tuile-compteur${!enRetard && !bientotKm && !prochaine && !actif('couts') ? ' tuile-pleine' : ''}`} onClick={() => demanderReleveCompteur(vehiculeId)}>
              <span className="petit">Compteur</span><strong>{kmEstime ? `≈ ${kmEstime.toLocaleString('fr-FR')}` : k.dernier ? k.dernier.km.toLocaleString('fr-FR') : '—'}</strong><span className="petit">{kmEstime && k.dernier ? `km estimés (relevé ${k.dernier.km.toLocaleString('fr-FR')}${ageReleve ? `, ${ageReleve.replace(/ · $/, '')}` : ''}) · ` : k.dernier ? `km · ${ageReleve}` : ''}<u>{k.dernier ? 'mettre à jour' : 'indiquer'}</u></span>
            </button>
            {enRetard
              ? <div className={actif('couts') ? undefined : 'tuile-large'}><span className="petit">En retard</span><strong className="chiffre-texte">{enRetard.libelle}</strong>{enRetard.restant && <span className="petit deux-lignes">{enRetard.restant}</span>}</div>
              : bientotKm
              ? <div className={actif('couts') ? undefined : 'tuile-large'}><span className="petit">{/^repère dépassé d/.test(bientotKm.restant ?? '') ? 'À contrôler' : 'Bientôt'}</span><strong className="chiffre-texte">{bientotKm.libelle}</strong><span className="petit deux-lignes">{bientotKm.restant ?? bientotKm.quand}</span></div>
              : (prochaine || actif('couts')) && <div><span className="petit">{prochaine?.estimee && !prochaine.auMois ? 'Échéance estimée' : 'Échéance'}</span><strong>{prochaine ? new Date(`${prochaine.date}T00:00:00`).toLocaleDateString('fr-FR', prochaine.auMois ? { month: 'short', year: 'numeric' } : prochaine.joursRestants <= 90 ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' }) : '—'}</strong>{prochaine && <span className="petit deux-lignes">{prochaine.libelle.replace(/ \((?:conseil habituel|votre rappel)\)$/, '')}</span>}</div>}
            {actif('couts') && <div><span className="petit">Dépenses</span><strong>{euros(d.couts.paiementsConfirmesCentimes, 0)}</strong><span className="petit">payées</span></div>}
          </div>
        </div>
      )}
      {d.usage === 'vendue' && (
        // Vendue : l'historique reste là, rien ne sonne plus. Une erreur se défait d'un toucher.
        <div className="carte">
          <strong>Voiture vendue</strong>
          <p className="second" style={{ margin: '4px 0 10px' }}>Son historique reste ici. Plus aucun rappel : ni à l’écran, ni au calendrier, ni en notification.</p>
          <button type="button" className="bouton" onClick={async () => { await api.definirUsage(vehiculeId, 'possede'); notifier({ type: 'ok', titre: 'Remise dans votre garage', texte: 'Ses rappels reprennent.' }); rafraichir(); }}><Undo2 size={14} /> Je ne l’ai pas vendue</button>
        </div>
      )}
      {d.confirme && d.essentiel && d.usage !== 'etude' && <CarteEssentiel key={vehiculeId} vehiculeId={vehiculeId} essentiel={d.essentiel} echeances={d.echeances} {...(plusieurs && nom ? { voiture: nom } : {})} />}
      {/* Après le premier bénéfice seulement : une échéance connue, sur une voiture à vous. */}
      {LOCAL && !enDemo() && d.confirme && d.essentiel?.lignes.some((l) => l.statut !== 'inconnu') && <InviteInstaller />}
      {LOCAL && !enDemo() && d.confirme && <RappelSauvegarde aller={aller} />}
      {!d.confirme && (
        <div className="carte" style={{ borderColor: 'var(--attention)', background: 'var(--attention-doux)' }}>
          <div className="ligne-espacee">
            <div>
              <h2>C’est bien votre voiture ?</h2>
              <div className="second">{d.resume}. Confirmez une seule fois : les documents suivants seront rangés avec elle tout seuls.</div>
            </div>
            <button className="bouton primaire" onClick={async () => { await api.confirmerVehicule(vehiculeId); notifier({ type: 'ok', titre: 'Véhicule confirmé' }); rafraichir(); }}>
              Confirmer l’identité
            </button>
          </div>
        </div>
      )}

      {d.alertes.map((a) => (
        <div key={a} className="carte" style={{ borderColor: 'var(--danger)', background: 'var(--danger-doux)' }}>
          <div className="ligne"><AlertTriangle size={18} color="var(--danger)" /><strong>{a}</strong></div>
        </div>
      ))}

      {prioritaire ? (
        <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }}>
          <CarteAction action={prioritaire} principale />
          <div className="grille cache-barre" style={{ gap: 12 }}>
            {suivantes.map((a) => <CarteAction key={a.id} action={a} />)}
            {suivantes.length === 0 && <div className="carte vide">Aucune autre action.</div>}
          </div>
        </div>
      ) : d.confirme && !amendes && !essentielAffiche ? (
        <div className="carte"><div className="ligne"><CheckCircle2 color="var(--ok)" /> <h2>Rien à faire pour l’instant d’après les documents connus.</h2></div></div>
      ) : null}
      {/* Mode simple (planche du 17/11) : l'accueil ne garde que le suivi et les rappels ; les papiers à ajouter attendent ailleurs. */}
      {aVoir.length > 0 && !(profil === 'simple' && LOCAL && essentielAffiche) && (
        <details className="carte repli montre-barre">
          <summary><span>{aVoir.length} autre{aVoir.length > 1 ? 's' : ''} chose{aVoir.length > 1 ? 's' : ''} à voir<span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>{aVoir.slice(0, 2).map((a) => a.titre).join(' · ')}{aVoir.length > 2 ? '…' : ''}</span></span><ChevronDown size={18} aria-hidden="true" /></summary>
          <div className="grille" style={{ marginTop: 12, gap: 12 }}>{aVoir.map((a) => <CarteAction key={a.id} action={a} />)}</div>
        </details>
      )}
      {autres.length > 0 && (
        <details className="carte cache-barre">
          <summary style={{ cursor: 'pointer' }}><strong>{autres.length} autre{autres.length > 1 ? 's' : ''} action{autres.length > 1 ? 's' : ''}</strong> <span className="muet">moins urgentes</span></summary>
          <div className="grille g2" style={{ marginTop: 12 }}>{autres.map((a) => <CarteAction key={a.id} action={a} />)}</div>
        </details>
      )}


      <div className="grille g4 cache-barre">
        <div className="carte kpi">
          <div className="etiquette"><Gauge size={14} /> Kilométrage connu</div>
          <div className="valeur">{k.dernier ? kmFr(k.dernier.km) : '—'}</div>
          <div className="sous">{k.dernier ? <>{dateFr(k.dernier.date)} · il y a {k.dernier.ageJours} j · {k.dernier.nature === 'releve' ? 'relevé' : 'déclaré'}</> : 'Aucun relevé'}</div>
          {k.estimationAujourdhui && k.dernier && k.dernier.ageJours > 7 && <div className="sous muet">Estimation du jour ≈ {kmFr(k.estimationAujourdhui)} (non enregistrée)</div>}
        </div>
        <div className="carte kpi">
          <div className="etiquette"><Wallet size={14} /> Dépenses certaines</div>
          <div className="valeur">{euros(d.couts.paiementsConfirmesCentimes, 0)}</div>
          <div className="sous">sur {euros(d.couts.factureCentimes, 0)} facturés ({d.couts.nbFactures} facture{d.couts.nbFactures > 1 ? 's' : ''})</div>
          {d.couts.mentionsAcquittees > 0 && <div className="sous muet">{d.couts.mentionsAcquittees} « acquittée » non prouvée{d.couts.mentionsAcquittees > 1 ? 's' : ''}</div>}
        </div>
        <div className="carte kpi">
          <div className="etiquette"><CalendarClock size={14} /> Prochaine échéance</div>
          <div className="valeur" style={{ fontSize: '1.125rem', marginTop: 4 }}>{prochaine ? prochaine.libelle : '—'}</div>
          <div className="sous">{prochaine ? <>{dateFr(prochaine.date)} <Delai jours={prochaine.joursRestants} /></> : 'Aucune échéance calculable'}</div>
        </div>
        <div className="carte kpi">
          <div className="etiquette"><Fuel size={14} /> Consommation réelle</div>
          <div className="valeur">{conso ? `${conso.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${conso.unite}` : '—'}<span className="muet" style={{ fontSize: '0.8125rem' }}>{conso ? ' /100 km' : ''}</span></div>
          <div className="sous">{conso ? `${conso.methode === 'plein_a_plein' ? 'plein-à-plein' : 'approximation'} sur ${kmFr(conso.kmMesures)}` : 'Ajoutez des pleins ou recharges'}</div>
          {d.energie.coutParCentKm !== null && <div className="sous muet">{euros(d.energie.coutParCentKm)} d’énergie /100 km</div>}
        </div>
      </div>

      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <div className={`carte ${actif('kilometrage') ? '' : 'cache-barre'}`}>
          <div className="carte-titre"><h2><Gauge size={16} /> Kilométrage</h2><span className="muet petit">{k.releves.length} relevé{k.releves.length > 1 ? 's' : ''}</span></div>
          <Courbe points={releves} format={(v) => `${Math.round(v / 1000)} k`} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })}
            pointsEstimes={k.estimationAujourdhui && k.dernier && k.dernier.ageJours > 7 ? [{ x: Date.now(), y: k.estimationAujourdhui, etiquette: `Estimation du jour ≈ ${kmFr(k.estimationAujourdhui)} (non enregistrée)` }] : []} />
          {k.incoherences.length > 0 && <div className="petit" style={{ color: 'var(--danger)' }}>Incohérence : {k.incoherences.join(' ; ')}</div>}
        </div>
        {/* Rien d'autre à surveiller : pas de carte vide sous « L'essentiel », la carte d'action dit déjà quoi ajouter. */}
        <div className={`carte${essentielAffiche && !echeances.length && !ctAMontrer && !d.assurance && !actif('entretien') ? ' cache-barre' : ''}`}>
          <div className="carte-titre"><h2><CalendarClock size={16} /> {essentielAffiche ? 'Autres échéances' : 'Échéances'}</h2>{(d.echeances.length > 0) && <a className="bouton discret petit" href={`/api/vehicules/${vehiculeId}/agenda.ics`} aria-label="Ajouter à l'agenda du téléphone toutes les échéances"><CalendarPlus size={13} /> Ajouter à l’agenda</a>}</div>
          <ul className="liste">
            {echeances.slice(0, 4).map((e) => (
              <li key={e.libelle} className="echeance">
                <span>{e.libelle}</span>
                <Delai jours={e.joursRestants} retardKm={e.retardKm} environ={e.retardKmEnviron} />
                <span className="muet petit">{dateFr(e.date)}</span>
              </li>
            ))}
            {ctAMontrer && (
              <li>
                <div className="ligne-espacee"><span>Dernier contrôle technique</span><span className={`badge ${ctLigne?.statut !== 'depasse' && (ctAMontrer.resultat?.startsWith('favorable') || ctAMontrer.resultat === 'contre_visite_passee') ? 'ok' : 'attention'}`}>{ctLigne?.statut === 'depasse' ? 'Plus valable' : ctAMontrer.contreVisite && ctAMontrer.resultat?.startsWith('favorable') ? 'Contre-visite passée' : ctAMontrer.resultat === 'favorable' ? 'Favorable' : ctAMontrer.resultat === 'favorable_declare' ? 'Fait' : ctAMontrer.resultat === 'contre_visite_passee' ? 'Contre-visite passée' : 'Défavorable'}</span></div>
                <div className="muet petit">{ctAMontrer.contreVisite && ctAMontrer.dateControle ? `Contrôle ${(ctLigne?.dernierAuMois && ctLigne.dernierControle === ctAMontrer.dateControle) || ctAMontrer.periodiqueAuMois ? `vers ${new Date(`${ctAMontrer.dateControle}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : `du ${dateFr(ctAMontrer.dateControle)}`}, contre-visite le ${dateFr(ctAMontrer.date)}` : `${ctAMontrer.resultat === 'contre_visite_passee' ? 'Contrôle ' : ''}${ctAuMois ? `vers ${new Date(`${ctAMontrer.date}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : `${ctAMontrer.resultat === 'contre_visite_passee' ? 'du ' : ''}${dateFr(ctAMontrer.date)}`}${ctAMontrer.resultat === 'contre_visite_passee' ? ', contre-visite passée ensuite' : ''}`}{ctAMontrer.defauts.length ? ` · ${ctAMontrer.defauts.length} défaillance${ctAMontrer.defauts.length > 1 ? 's' : ''} relevée${ctAMontrer.defauts.length > 1 ? 's' : ''}` : ''}</div>
              </li>
            )}
            {echeances.length > 4 && <li><button className="bouton discret petit" onClick={() => aller('agenda')}>Voir les {d.echeances.length} échéances dans l’agenda</button></li>}
            {!echeances.length && !ctAMontrer && <li className="muet">{essentielAffiche ? 'Aucune autre date à surveiller. Ajoutez l’attestation d’assurance : son échéance s’affichera ici.' : 'Aucune date à surveiller pour l’instant. Ajoutez le dernier contrôle technique ou l’attestation d’assurance : leurs échéances s’afficheront ici.'}</li>}
          </ul>
          {d.usage !== 'etude' && (d.assurance || actif('entretien')) && <BlocAssurance a={d.assurance} />}
          {d.critair && actif('critair') && <BlocCritair c={d.critair} />}
        </div>
      </div>

      {d.usage !== 'etude' && <CartePenseBetes vehiculeId={vehiculeId} kmEstime={kmEstime} />}
      {d.confirme && d.usage === 'possede' && (
        // Vendue : un toucher, et ses rappels s'arrêtent (l'historique reste). Annuler la remet.
        <div style={{ textAlign: 'center' }}>
          <button type="button" className="bouton discret petit" onClick={async () => {
            const r = await api.definirUsage(vehiculeId, 'vendue') as { lotId?: string };
            notifier({ type: 'ok', titre: 'Voiture vendue', texte: 'Son historique reste ; ses rappels s’arrêtent.', ...(r?.lotId ? { action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId!); rafraichir(); } } } : {}) });
            rafraichir();
          }}>J’ai vendu cette voiture</button>
        </div>
      )}

      <div className="grille g2">
        {/* Sur téléphone, replié : l'essentiel d'abord ; un toucher montre les derniers ajouts et permet de les retirer. */}
        <details className="carte repli derniers-ajouts" open={!LOCAL}>
          <summary><span><span className="ligne" style={{ gap: 6 }}><Clock size={16} /> Derniers ajouts</span><span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>{resumeAjouts(d.dernieres)}</span></span><ChevronDown size={18} aria-hidden="true" /></summary>
          {d.enAttente > 0 && actif('validation') && <button className="lien petit montre-barre" style={{ marginBottom: 10, textAlign: 'left' }} onClick={() => aller('validation')}><Inbox size={13} /> {d.enAttente} lecture{d.enAttente > 1 ? 's' : ''} à vérifier, quand vous voulez</button>}
          <div style={{ textAlign: 'right', marginTop: 8 }}><button className="bouton discret petit" onClick={() => aller('historique')}>Tout l’historique</button></div>
          <ul className="liste">
            {ajoutsUtiles(d.dernieres).slice(0, 5).map((x) => (
              <li key={x.lotId}>
                <div className="ligne-espacee">
                  <strong>{x.titre}{x.date ? ` · ${dateFr(x.date)}` : ''}</strong>
                  {x.etat !== 'annule' && (
                    <button className="bouton discret petit" aria-label={`Retirer : ${x.titre}${x.date ? ` (${dateFr(x.date)})` : ""}`} onClick={async () => {
                      let r: { vehiculesRetires?: string[] } | undefined;
                      try { r = (await api.annulerLot(x.lotId)) as typeof r; } catch (e) { notifier({ type: 'attention', titre: 'Retrait impossible', texte: (e as Error).message }); return; }
                      // Un véhicule retiré avec son seul document ne se rétablit pas : on n'offre « Rétablir » que si rien d'autre n'a disparu.
                      const retablissable = !r?.vehiculesRetires?.length;
                      notifier({ type: 'ok', titre: `Retiré : ${x.titre}${x.date ? ` du ${dateFr(x.date)}` : ''}`, texte: x.saisie ? 'Cette note n’est plus prise en compte.' : `Ce qu’il avait apporté n’est plus pris en compte.${x.document ? ' Le document reste gardé.' : ''}`, ...(retablissable ? { action: { libelle: 'Rétablir', faire: async () => { await api.retablirLot(x.lotId); rafraichir(); } } } : {}) });
                      rafraichir();
                    }}><Undo2 size={13} /> Retirer</button>
                  )}
                </div>
                <div className="muet petit">{x.explication}</div>
              </li>
            ))}
          </ul>
        </details>
        {(d.manques.length > 0 || d.enAttente > 0 || d.ct?.defauts.some((x) => !x.clos && x.gravite !== 'mineure')) && <div className="carte cache-barre">
          <div className="carte-titre"><h2><ListChecks size={16} /> À compléter</h2>{d.enAttente > 0 && actif('validation') && <button className="bouton discret petit" onClick={() => aller('validation')}><Inbox size={13} /> {d.enAttente} à valider, quand vous voulez</button>}</div>
          <ul className="liste">
            {d.manques.map((m) => <li key={m}><span className="badge">Manquant</span> {m}</li>)}
            {d.ct?.defauts.filter((x) => !x.clos && x.gravite !== 'mineure').map((x) => (
              <li key={x.code}><span className="badge attention">CT</span> {x.libelle} <span className="muet">({x.gravite})</span></li>
            ))}
            {!d.manques.length && <li className="muet">Rien à compléter pour l’instant.</li>}
          </ul>
        </div>}
      </div>
    </div>
  );
}

/** Résumé replié des derniers ajouts : ce qui a été ajouté, pas les « Je ne sais pas » répondus aux questions. */
function resumeAjouts(liste: { titre: string }[]): string {
  const utiles = ajoutsUtiles(liste);
  const vrais = utiles.filter((x) => !/^Je ne sais pas/.test(x.titre));
  return (vrais.length ? vrais : utiles).slice(0, 2).map((x) => x.titre).join(' · ') || 'Rien pour l’instant';
}

/** Relevés du compteur notés chaque semaine : seul le plus récent reste dans « Derniers ajouts », pour que la vidange ou le contrôle ne disparaissent pas en une semaine (les autres sont dans l’historique). */
function ajoutsUtiles<T extends { titre: string }>(liste: T[]): T[] {
  const premier = liste.findIndex((x) => /^Kilométrage/.test(x.titre));
  // « Je ne sais pas : vidange » suivi plus tard de la vraie vidange (facture retrouvée) : la réponse corrigée ne traîne plus à côté.
  const sujet = (t: string) => t.toLowerCase().replace(/^je ne sais pas : /, '').replace(/ (avant|arrière)$/, '').replace(/^premier /, '');
  const corrige = (x: T, i: number) => /^Je ne sais pas : /.test(x.titre) && liste.slice(0, i).some((y) => !/^Je ne sais pas/.test(y.titre) && sujet(y.titre).startsWith(sujet(x.titre)));
  return liste.filter((x, i) => (!/^Kilométrage/.test(x.titre) || i === premier) && !corrige(x, i));
}
