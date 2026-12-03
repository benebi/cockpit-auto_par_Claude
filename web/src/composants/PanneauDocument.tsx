import { useAdresseLocale } from '../natif/adresse';
import { useEffect, useMemo, useState, useRef } from 'react';
import { Check, EyeOff, FileText, Pencil, Trash2, Undo2, X } from 'lucide-react';
import { api, APPAREIL, texteRapport, dateFr, type AssertionVue, type DocumentDetail } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { ChoixTypeDocument } from './ChoixTypeDocument';
import { BadgeStatut, LIBELLES_METHODE, LIBELLES_NATURE, useDialogue } from './communs';
import { datesEnClair } from '../contexte';

/** Surligne l'extrait de preuve dans le texte de la page. */
function TexteAvecPreuve({ texte, debut, fin, defiler }: { texte: string; debut?: number; fin?: number; defiler: boolean }) {
  if (debut === undefined || fin === undefined) return <pre className="page-texte">{texte}</pre>;
  return (
    <pre className="page-texte">
      {texte.slice(0, debut)}
      <mark className="preuve" ref={(el) => { if (defiler) el?.scrollIntoView({ block: 'center' }); }}>{texte.slice(debut, fin)}</mark>
      {texte.slice(fin)}
    </pre>
  );
}

/** Image (photo ou page scannée) avec un cadre sur les mots qui forment la preuve. */
function ImageAvecPreuve({ src, mots, debut, fin, defiler }: { src: string; mots: DocumentDetail['mots'] extends (infer T)[] | null ? T : never; debut?: number; fin?: number; defiler?: boolean }) {
  const [taille, setTaille] = useState<{ l: number; h: number } | null>(null);
  const cadres = debut === undefined || fin === undefined ? [] : mots.filter((m) => m.fin > debut && m.debut < fin);
  const adresse = useAdresseLocale(src);
  return (
    <div className="image-preuve">
      <img src={adresse} alt="Original du document" onLoad={(e) => setTaille({ l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
      {taille && cadres.map((m, i) => (
        <div key={i} className="cadre-preuve" ref={i === 0 && defiler ? (el) => { el?.scrollIntoView({ block: 'center' }); } : undefined} style={{ left: `${(m.x0 / taille.l) * 100}%`, top: `${(m.y0 / taille.h) * 100}%`, width: `${((m.x1 - m.x0) / taille.l) * 100}%`, height: `${((m.y1 - m.y0) / taille.h) * 100}%` }} />
      ))}
    </div>
  );
}

function LigneInformation({ a, choisie, choisir, apresAction }: { a: AssertionVue; choisie: boolean; choisir: () => void; apresAction: () => void }) {
  const { notifier } = useApp();
  const [edition, setEdition] = useState(false);
  const [valeur, setValeur] = useState('');
  const corriger = async () => {
    try {
      await api.corriger(a.id, valeur);
      notifier({ type: 'ok', titre: 'Correction enregistrée', texte: "L’ancienne valeur reste visible dans le journal." });
      setEdition(false);
      apresAction();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Correction impossible', texte: (e as Error).message });
    }
  };
  return (
    <li className={`ligne-lue ${choisie ? 'choisie' : ''} ${a.statut === 'corrigee' ? 'remplacee' : ''}`} onClick={choisir}>
      <div className="ligne-espacee">
        <span className="muet petit">{a.libelle}</span>
        <span className={a.active && (a.statut === 'auto_appliquee' || a.statut === 'confirmee') ? 'detail-technique' : ''}><BadgeStatut statut={a.statut} active={a.active} /></span>
      </div>
      {edition ? (
        <div className="ligne ligne-lue-edition" style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
          <input className="champ" autoFocus aria-label={`Nouvelle valeur : ${a.libelle}`} value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder={a.valeur} onKeyDown={(e) => e.key === 'Enter' && corriger()} />
          <button className="bouton primaire petit" onClick={corriger}>Enregistrer</button>
          <button className="bouton discret petit" onClick={() => setEdition(false)}>Annuler</button>
        </div>
      ) : (
        <div className="ligne-espacee" style={{ marginTop: 2 }}>
          <strong>{a.valeur}</strong>
          <span className="ligne" onClick={(e) => e.stopPropagation()}>
            {a.statut === 'proposee' && (
              <button className="bouton petit" title="Confirmer" onClick={async () => { await api.confirmer(a.id); notifier({ type: 'ok', titre: 'Information confirmée' }); apresAction(); }}>
                <Check size={14} /> Confirmer
              </button>
            )}
            {a.statut !== 'corrigee' && a.type !== 'defaut_ct' && a.type !== 'operation' && a.type !== 'plein' && (
              <button className="bouton discret petit" aria-label={`Corriger : ${a.libelle}`} onClick={() => { setValeur(''); setEdition(true); }}><Pencil size={14} aria-hidden="true" /> <span className="libelle-corriger" aria-hidden="true">Corriger</span></button>
            )}
          </span>
        </div>
      )}
      <div className="muet petit detail-technique" style={{ marginTop: 2 }}>
        {LIBELLES_NATURE[a.nature] ?? a.nature} · {LIBELLES_METHODE[a.methode] ?? a.methode} · confiance {Math.round(a.confiance * 100)} %{a.dateEffet ? ` · ${dateFr(a.dateEffet)}` : ''}
      </div>
    </li>
  );
}

export function PanneauDocument() {
  const { document: ouvert, fermerDocument, version, rafraichir, notifier } = useApp();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [choix, setChoix] = useState<string | undefined>(undefined);
  const [vue, setVue] = useState<'original' | 'partage'>('original');
  const [cav, setCav] = useState<Awaited<ReturnType<typeof api.documentCaviarde>> | null>(null);
  const [confirmerEffacement, setConfirmerEffacement] = useState(false);
  const [confirmerRetrait, setConfirmerRetrait] = useState(false);
  // Écran étroit (téléphone) : même seuil que la feuille de style.
  const [etroit, setEtroit] = useState(() => typeof matchMedia === 'function' && matchMedia('(max-width: 720px)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia('(max-width: 720px)');
    const suivre = () => setEtroit(m.matches);
    m.addEventListener('change', suivre);
    return () => m.removeEventListener('change', suivre);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    setChoix(ouvert.assertionId);
    setConfirmerEffacement(false);
    setConfirmerRetrait(false);
    api.document(ouvert.id).then(setDoc).catch(() => setDoc(null));
  }, [ouvert, version]);

  useEffect(() => {
    setCav(null);
    if (ouvert && vue === 'partage') api.documentCaviarde(ouvert.id).then(setCav).catch(() => setCav(null));
  }, [ouvert, vue, version]);

  const boite = useRef<HTMLDivElement>(null);
  useDialogue(boite, !!ouvert, fermerDocument);

  const choisie = useMemo(() => doc?.assertions.find((a) => a.id === choix) ?? doc?.assertions[0], [doc, choix]);
  if (!ouvert) return null;
  const page = choisie?.preuve?.page ?? 1;
  const image = doc?.images?.[page - 1];

  // Une note écrite à la main n'est pas un document : ni « reçu », ni « original », ni « version partagée » (essais à froid).
  const saisie = doc?.type === 'texte_libre';
  const blocDocument = () => !doc ? null : saisie ? (
            <div className="panneau-document">
              <h3 className="panneau-titre-document">Votre note</h3>
              <TexteAvecPreuve texte={doc.pages[0] ?? ''} debut={choisie?.preuve?.debut} fin={choisie?.preuve?.fin} defiler={!!choix} />
            </div>
  ) : (
            <div className="panneau-document">
              <h3 className="panneau-titre-document">Le document</h3>
              <div className="ligne-espacee" style={{ marginBottom: 8 }}>
                <div className="segments" role="tablist" aria-label="Version affichée">
                  <button role="tab" id="onglet-original" aria-controls="vue-document" aria-selected={vue === 'original'} tabIndex={vue === 'original' ? 0 : -1} className={vue === 'original' ? 'actif' : ''} onClick={() => setVue('original')}>Original</button>
                  <button role="tab" id="onglet-partage" aria-controls="vue-document" aria-selected={vue === 'partage'} tabIndex={vue === 'partage' ? 0 : -1} className={vue === 'partage' ? 'actif' : ''} onClick={() => setVue('partage')}><EyeOff size={13} aria-hidden="true" /> Version partagée</button>
                </div>
                {doc.pages.length > 1 && <span className="muet petit">Page {page} sur {doc.pages.length}</span>}
              </div>
              <div id="vue-document" role="tabpanel" aria-labelledby={vue === 'original' ? 'onglet-original' : 'onglet-partage'}>
              {vue === 'original' ? (
                image && doc.mots ? (
                  <ImageAvecPreuve src={`/api/coffre/${image}`} mots={doc.mots[page - 1] ?? []} debut={choisie?.preuve?.debut} fin={choisie?.preuve?.fin} defiler={!!choix} />
                ) : (
                  <TexteAvecPreuve texte={doc.pages[page - 1] ?? ''} debut={choisie?.preuve?.debut} fin={choisie?.preuve?.fin} defiler={!!choix} />
                )
              ) : !cav ? (
                <div className="vide">Préparation de la version caviardée…</div>
              ) : cav.exclu ? (
                <div className="carte" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}><EyeOff size={16} /> {cav.raison}</div>
              ) : (
                <>
                  <div className="petit second" style={{ marginBottom: 6 }}>
                    Ce que recevrait un acheteur dans le dossier vendeur : {cav.pages[page - 1]?.nbMasques ?? 0} zone{(cav.pages[page - 1]?.nbMasques ?? 0) > 1 ? 's' : ''} masquée{(cav.pages[page - 1]?.nbMasques ?? 0) > 1 ? 's' : ''} (nom, adresse, VIN, coordonnées).
                  </div>
                  {cav.pages[page - 1]?.image ? (
                    <div className="image-preuve"><img src={cav.pages[page - 1]!.image!} alt="Version caviardée du document" /></div>
                  ) : (
                    <pre className="page-texte">{cav.pages[page - 1]?.texte ?? ''}</pre>
                  )}
                </>
              )}
              </div>
            </div>
  );
  const carteDecision = () => !doc ? null : (
    doc.lot && (
                <div className={`carte carte-decision ${doc.lot.etat !== 'applique' || doc.lot.contradictions.length ? 'a-voir' : ''}`} style={{ padding: 12, marginBottom: 12, background: 'var(--surface-2)', boxShadow: 'none' }}>
                  <div className={`petit ${doc.lot.etat === 'applique' && !doc.lot.contradictions.length ? 'detail-technique' : ''}`}><strong className="detail-technique">Décision : </strong>{datesEnClair(doc.lot.explication)}</div>
                  {doc.lot.contradictions.map((c) => <div key={c} className="petit" style={{ color: 'var(--danger)', marginTop: 4 }}>{datesEnClair(c)}</div>)}
                  {/* Loin du bouton Fermer, nommé par son effet, et confirmé en deux temps. */}
                  {doc.lot.etat !== 'annule' && (confirmerRetrait ? (
                    <div className="ligne" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }} role="group" aria-label="Confirmer le retrait">
                      <span className="petit" style={{ flexBasis: '100%' }}>{saisie ? 'Ce que cette note a apporté sera retiré du suivi.' : 'Les informations lues sur ce document seront retirées du suivi. Le document lui-même reste gardé dans l’appli.'}</span>
                      <button className="bouton petit danger" autoFocus onClick={async () => {
                        try {
                          const lot = doc.lot!.id;
                          await api.annulerLot(lot);
                          notifier({ type: 'ok', titre: saisie ? 'Note retirée' : 'Informations retirées', texte: saisie ? 'Ce qu’elle avait apporté n’est plus pris en compte.' : 'Tout ce que ce document avait apporté est retiré.', action: { libelle: 'Rétablir', faire: async () => { await api.retablirLot(lot); rafraichir(); } } });
                          rafraichir();
                          fermerDocument();
                        } catch (e) {
                          notifier({ type: 'danger', titre: 'Retrait impossible', texte: (e as Error).message });
                        }
                      }}><Undo2 size={14} aria-hidden="true" /> Oui, retirer ces informations</button>
                      <button className="bouton petit" onClick={() => setConfirmerRetrait(false)}>Garder les informations</button>
                    </div>
                  ) : (
                    <button className="bouton petit bouton-retirer-lu" style={{ marginTop: 10 }} onClick={() => setConfirmerRetrait(true)}><Undo2 size={14} aria-hidden="true" /> {saisie ? 'Retirer cette note' : 'Retirer ce que ce document a ajouté'}</button>
                  ))}
                </div>
              )
  );
  // Travaux proposés par le garage : sous chacun, ce que disent les autres documents. Des faits, jamais un avis.
  const blocAvantDevis = () => !doc?.avantDevis?.lignes.length ? null : (
    <section className="avant-devis" aria-labelledby="titre-avant-devis">
      <h3 id="titre-avant-devis">{doc.avantDevis.nature === 'devis' ? 'Avant d’accepter ce devis' : 'Travaux conseillés : ce que disent vos documents'}</h3>
      <ul className="avant-devis-lignes">
        {doc.avantDevis.lignes.map((l) => (
          <li key={l.libelle}>
            <strong className="avant-devis-travail">{l.libelle}</strong>
            {l.constats.map((c) => <span key={c} className="avant-devis-constat">{c}</span>)}
          </li>
        ))}
      </ul>
      <p className="avant-devis-rappel">{doc.avantDevis.rappel}</p>
    </section>
  );
  const blocLu = () => !doc ? null : (
<>
              <h3 style={{ marginBottom: 8 }}>{saisie ? 'Ce qui a été compris' : 'Ce qui a été lu'}</h3>
              <p className="muet petit" style={{ marginTop: 0 }}>{doc.lot?.etat === 'applique' && !doc.lot.contradictions.length ? (saisie ? 'Tout est déjà rangé. Corrigez seulement ce qui est faux.' : 'Tout est déjà rangé. Corrigez seulement ce qui est faux ; touchez une ligne pour voir où c’était écrit.') : 'Corrigez ce qui est faux ; touchez une ligne pour voir où c’était écrit.'}</p>
              <ul className="liste" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {doc.assertions.map((a) => (
                  <LigneInformation key={a.id} a={a} choisie={!!choix && choisie?.id === a.id} choisir={() => setChoix(a.id)} apresAction={rafraichir} />
                ))}
              </ul>
              {!doc.assertions.length && <div className="vide">Rien n’a pu être lu sur ce document. Il reste gardé dans l’appli.</div>}
</>
  );
  const zoneDanger = () => !doc ? null : (
              <div className="zone-danger">
                <div className="petit"><strong>Effacer définitivement</strong></div>
                <div className="petit second">{saisie ? `Le texte de la note et ce qu'elle a apporté sont supprimés de ${APPAREIL}. C'est irréversible.` : <>L'original, son texte et les informations qu'il a apportées sont supprimés de {APPAREIL}. Contrairement au retrait des informations, c'est irréversible. Les exports déjà téléchargés ne sont pas concernés.</>}</div>
                {confirmerEffacement ? (
                  <div className="ligne" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <button className="bouton petit danger-plein" onClick={async () => {
                      try {
                        const r = await api.effacerDocument(doc.id);
                        notifier({ type: r.verifie ? 'ok' : 'danger', titre: saisie ? 'Note effacée' : 'Document effacé', texte: texteRapport(r) });
                        fermerDocument();
                        rafraichir();
                      } catch (e) {
                        notifier({ type: 'danger', titre: 'Effacement impossible', texte: (e as Error).message });
                      }
                    }}><Trash2 size={14} /> Confirmer l’effacement</button>
                    <button className="bouton petit" onClick={() => setConfirmerEffacement(false)}>Garder le document</button>
                  </div>
                ) : (
                  <button className="bouton petit danger" style={{ marginTop: 8 }} onClick={() => setConfirmerEffacement(true)}><Trash2 size={14} /> Effacer définitivement</button>
                )}
              </div>
  );
  const aVoir = !!doc?.lot && (doc.lot.etat !== 'applique' || doc.lot.contradictions.length > 0);
  return (
    <div className="voile" onClick={fermerDocument}>
      <div ref={boite} className="panneau" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Document et preuves" tabIndex={-1}>
        <div className="panneau-entete">
          <div className="ligne" style={{ minWidth: 0 }}>
            <FileText size={18} />
            <div style={{ minWidth: 0 }}>
              <h2 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc ? libelleType(doc.type) : 'Document'}</h2>
              {doc && saisie && <div className="muet petit">Écrite le {dateFr(doc.recuLe)}</div>}
              {doc && !saisie && <div className="muet petit">{doc.nom} · reçu le {dateFr(doc.recuLe)}{doc.confianceOcr !== null ? <span className="detail-technique"> · lecture optique {Math.round(doc.confianceOcr * 100)} %</span> : null}</div>}
            </div>
          </div>
          <div className="ligne panneau-actions">
            {doc?.original && <a className="bouton petit" href={`/api/coffre/${doc.original}`} target="_blank" rel="noreferrer">Ouvrir l’original</a>}
            <button className="bouton discret panneau-fermer" onClick={fermerDocument} aria-label="Fermer"><X size={18} aria-hidden="true" /></button>
          </div>
        </div>
        {doc?.type === 'inconnu' && (
          <div className="reclasser-document">
            <div className="petit second">L’appli n’a pas reconnu ce document. Qu’est-ce que c’est ? Il sera relu comme tel.</div>
            <ChoixTypeDocument documentId={doc.id} choisi={(r) => { if (r) notifier({ type: r.etat === 'applique' ? 'ok' : 'info', titre: `Relu comme ${libelleType(r.type).toLowerCase()}`, texte: r.explication }); }} />
          </div>
        )}
        {!doc ? <div className="vide chargement" role="status">Chargement…</div> : (
          <div className="panneau-corps">
            {/* Sur téléphone, ce qui a été lu passe avant l'image : l'ordre du code suit l'ordre affiché,
                pour qu'un lecteur d'écran lise dans le même ordre que l'œil. */}
            {!etroit && blocDocument()}
            <div className="panneau-lu">
              {(!etroit || aVoir) && carteDecision()}
              {blocAvantDevis()}
              {blocLu()}
              {etroit && !aVoir && carteDecision()}
              {zoneDanger()}
            </div>
            {etroit && blocDocument()}
          </div>
        )}
      </div>
    </div>
  );
}
