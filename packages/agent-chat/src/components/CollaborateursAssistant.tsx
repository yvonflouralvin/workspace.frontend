"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AddOutlined,
  DeleteOutlineOutlined,
  EditOutlined,
  ErrorOutlineOutlined,
  ForumOutlined,
  GroupOutlined,
  HistoryOutlined,
  KeyOutlined,
  LockOutlined,
  PlayArrowOutlined,
  SmartToyOutlined,
} from "@mui/icons-material";
import { FORM_CONTROL, FormField } from "@repo/ui/FormField";
import { FormDrawer } from "@repo/ui/FormDrawer";
import { Switch } from "@repo/ui/Switch";
import { useConfirmSuppression } from "@repo/ui/hooks/useConfirmSuppression";
import {
  creerCollaborateur,
  creerTache,
  lancerMission,
  listerCollaborateurs,
  listerDelegables,
  listerEchanges,
  listerGroupesAutorises,
  listerMissions,
  listerRoles,
  lireMission,
  modifierCollaborateur,
  modifierTache,
  reglerDelegables,
  reglerGroupesAutorises,
  supprimerTache,
} from "../api/collaborateurs";
import { PROFILS, TACHES_SUGGEREES } from "../lib/metiers";
import { Markdown } from "../lib/markdown";
import type {
  Collaborateur,
  EchangeEntreAgents,
  GroupeAutorise,
  GroupeDelegable,
  Mission,
  NiveauAcces,
  RoleCollaborateur,
  TacheRecurrente,
} from "../types";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** « Contrôleur interne » → « controleur-interne ». Les accents d'abord : le
 *  service n'accepte que des lettres sans accent, et « contrôleur » amputé de
 *  son ô donnerait « contr-leur ». */
export function enCle(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Les bornes de la clé, telles que le service les impose
 *  (`CreationCollaborateur`, `min_length=3`, `max_length=40`). Recopiées parce
 *  que rien ne les transporte : le service ne les publie pas, et un formulaire
 *  qui les devine se périme en silence. */
export const CLE_MIN = 3;
export const CLE_MAX = 40;

/** Ce qui cloche dans une clé, ou `null` si elle passe.
 *
 *  Le `pattern` du champ l'exige déjà — et ne l'a pas empêché au moins une
 *  fois : une clé de deux caractères est partie, le service l'a refusée en
 *  422, et l'écran n'a pas su le dire. On ne confie donc pas la règle à la
 *  seule validation du navigateur, qui s'applique quand elle veut et dont le
 *  message ne nomme pas la contrainte. */
export function souciDeLaCle(cle: string): string | null {
  const nette = cle.trim().toLowerCase();
  if (nette.length < CLE_MIN) {
    return `La clé fait au moins ${CLE_MIN} caractères.`;
  }
  if (nette.length > CLE_MAX) {
    return `La clé ne dépasse pas ${CLE_MAX} caractères.`;
  }
  if (!/^[a-z][a-z0-9-]*[a-z0-9]$/.test(nette)) {
    return "La clé commence par une lettre, se termine par une lettre ou un chiffre, et ne contient que des lettres, des chiffres et des tirets.";
  }
  return null;
}

/** Tant qu'une mission tourne, on redemande. Elle dure des dizaines de
 *  secondes : un écran qui ne bouge pas pendant ce temps donne l'impression
 *  que le bouton n'a rien fait. */
const RYTHME_SUIVI_MS = 3000;

type Onglet = "profil" | "taches" | "groupes" | "delegables" | "echanges" | "passages";

const ONGLETS: { cle: Onglet; libelle: string; Icone: typeof EditOutlined }[] = [
  { cle: "profil", libelle: "Profil", Icone: EditOutlined },
  { cle: "taches", libelle: "Tâches", Icone: HistoryOutlined },
  { cle: "groupes", libelle: "Groupes autorisés", Icone: GroupOutlined },
  { cle: "delegables", libelle: "Droits délégables", Icone: KeyOutlined },
  { cle: "echanges", libelle: "Échanges", Icone: ForumOutlined },
  { cle: "passages", libelle: "Passages", Icone: PlayArrowOutlined },
];

/** Les trois états d'une ligne de l'onglet « Groupes autorisés ».
 *
 *  « Aucun » est un état à part entière, pas l'absence de choix : c'est lui
 *  qui ferme la porte, et le cacher derrière une case décochée laisserait
 *  croire qu'on n'a pas encore réglé. */
const NIVEAUX: { valeur: NiveauAcces | null; libelle: string; aide: string }[] = [
  { valeur: null, libelle: "Aucun", aide: "ne peut pas le solliciter" },
  { valeur: "LECTURE", libelle: "Lecture", aide: "peut lui demander de regarder et de rendre compte" },
  { valeur: "ECRITURE", libelle: "Écriture", aide: "peut lui faire modifier des données" },
];

/** Le métier proposé d'emblée — le premier que le service sert.
 *
 *  ET C'EST LUI QUI DOIT DONNER LE PROFIL. Les deux sortaient d'endroits
 *  différents : le métier du premier rôle servi (classés par clé, donc
 *  « Assistant médical »), le profil de `controleur` écrit en dur juste à
 *  côté. Le formulaire s'ouvrait donc sur un métier et le texte d'un AUTRE,
 *  et qui ne relisait pas le champ créait un assistant médical avec le profil
 *  d'un contrôleur interne. Une fonction pour que les deux ne puissent plus
 *  se séparer.
 */
export function metierDeDepart(roles: RoleCollaborateur[]): string {
  return roles[0]?.cle ?? "controleur";
}

export function quand(t: Pick<TacheRecurrente, "cadence" | "heure" | "jour">): string {
  if (t.cadence === "MANUELLE") return "À la demande";
  const heure = `${String(t.heure).padStart(2, "0")} h`;
  if (t.cadence === "HEBDOMADAIRE") return `Chaque ${JOURS[t.jour ?? 0]} à ${heure}`;
  return `Tous les jours à ${heure}`;
}

/** Ce qu'on affiche sous le nom d'un collaborateur. Les tâches ACTIVES
 *  seulement : une tâche en pause ne dit rien de ce qu'il fera. */
export function resumeDesTaches(taches: TacheRecurrente[]): string {
  const actives = taches.filter((t) => t.actif && t.cadence !== "MANUELLE");
  if (taches.length === 0) return "aucune tâche — il ne se réveillera jamais";
  if (actives.length === 0) return "aucune tâche active";
  if (actives.length === 1) return quand(actives[0]!).toLowerCase();
  return `${actives.length} tâches récurrentes`;
}

function dateCourte(valeur: string | null): string {
  if (!valeur) return "jamais";
  const d = new Date(valeur.endsWith("Z") ? valeur : `${valeur}Z`);
  return d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

const TEINTE_STATUT: Record<Mission["statut"], string> = {
  EN_ATTENTE: "bg-surface-container text-on-surface-variant",
  EN_COURS: "bg-tertiary/10 text-tertiary",
  SUSPENDUE: "bg-status-review-container text-status-review",
  REUSSIE: "bg-secondary/10 text-secondary",
  ECHOUEE: "bg-error-container text-error",
};

const LIBELLE_STATUT: Record<Mission["statut"], string> = {
  EN_ATTENTE: "En attente",
  EN_COURS: "En cours…",
  SUSPENDUE: "Attend une réponse",
  REUSSIE: "Terminée",
  ECHOUEE: "Échec",
};

/** LE TOUR EST FINI — à ne pas confondre avec « le travail est fait ».
 *
 *  `SUSPENDUE` est une fin de tour : le collaborateur a posé ce qu'il
 *  attend et dort jusqu'à la réponse. L'oublier faisait tourner le suivi
 *  indéfiniment, et le bouton « faire passer » paraissait sans effet alors
 *  que tout s'était bien passé. */
export function tourFini(statut: Mission["statut"]): boolean {
  return statut === "REUSSIE" || statut === "ECHOUEE" || statut === "SUSPENDUE";
}

const ORIGINE: Record<Mission["declencheur"], string> = {
  PLANIFIE: "",
  MANUEL: " · lancé à la main",
  INBOX: " · demandé depuis la boîte",
  TACHE: " · tâche assignée",
};

export function CollaborateursAssistant({
  peutGerer,
  base,
  lienTache,
}: {
  peutGerer: boolean;
  base?: string;
  /** L'adresse de la tâche d'un passage, dans l'app qui monte ce composant.
   *  Elle vient d'elle et non d'ici : un paquet partagé ne connaît pas les
   *  routes de ses consommateurs. Sans elle, rien n'est cliquable — et le
   *  reste s'affiche quand même. */
  lienTache?: (taskId: number) => string;
}) {
  const [collaborateurs, setCollaborateurs] = useState<Collaborateur[] | null>(null);
  const [roles, setRoles] = useState<RoleCollaborateur[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [ouvert, setOuvert] = useState<number | null>(null);

  const recharger = useCallback(async () => {
    try {
      setCollaborateurs(await listerCollaborateurs(base));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Chargement impossible");
    }
  }, [base]);

  useEffect(() => {
    void recharger();
    listerRoles(base)
      .then(setRoles)
      .catch(() => setRoles([]));
  }, [recharger, base]);

  const libelleRole = (cle: string) => roles.find((r) => r.cle === cle)?.libelle ?? cle;

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-5">
        <p className="text-body-md text-on-surface-variant max-w-[62ch]">
          Un collaborateur a un <strong className="text-on-surface">profil</strong> — qui
          il est, comment il travaille — et autant de{" "}
          <strong className="text-on-surface">tâches récurrentes</strong> qu&apos;on veut :
          un relevé le matin, une clôture le soir. On peut aussi lui confier un travail
          ponctuel depuis la boîte de réception. Il a un compte, des groupes et des droits
          comme n&apos;importe quel membre — et il ne fait que lire.
        </p>
        {peutGerer && (
          <button
            type="button"
            onClick={() => setFormulaireOuvert(true)}
            className="flex-none inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-label-md text-on-primary shadow-button hover:bg-primary-container transition-colors"
          >
            <AddOutlined style={{ fontSize: 18 }} />
            Nouveau collaborateur
          </button>
        )}
      </div>

      {erreur && (
        <p className="mb-4 flex items-center gap-1.5 text-body-sm text-error">
          <ErrorOutlineOutlined style={{ fontSize: 16 }} />
          {erreur}
        </p>
      )}

      {collaborateurs === null ? (
        <p className="text-body-md text-on-surface-variant">Chargement…</p>
      ) : collaborateurs.length === 0 ? (
        <Vide peutGerer={peutGerer} onCreer={() => setFormulaireOuvert(true)} />
      ) : (
        <ul className="flex flex-col gap-3">
          {collaborateurs.map((c) => (
            <CarteCollaborateur
              key={c.id}
              collaborateur={c}
              role={libelleRole(c.role)}
              peutGerer={peutGerer}
              ouvert={ouvert === c.id}
              onBasculer={() => setOuvert(ouvert === c.id ? null : c.id)}
              onChange={recharger}
              base={base}
              lienTache={lienTache}
            />
          ))}
        </ul>
      )}

      {formulaireOuvert && (
        <FormulaireCollaborateur
          roles={roles}
          base={base}
          onClose={() => setFormulaireOuvert(false)}
          onCree={async () => {
            setFormulaireOuvert(false);
            await recharger();
          }}
        />
      )}
    </div>
  );
}

function Vide({ peutGerer, onCreer }: { peutGerer: boolean; onCreer: () => void }) {
  return (
    <div className="rounded-2xl border border-outline-soft bg-surface-container-low p-6 text-center">
      <SmartToyOutlined style={{ fontSize: 32 }} className="text-outline" />
      <p className="mt-2 text-body-md text-on-surface">Aucun collaborateur pour le moment.</p>
      <p className="mt-1 text-body-sm text-on-surface-variant max-w-[52ch] mx-auto">
        Le plus simple pour commencer est un <strong>contrôleur interne</strong> : il ne
        touche à rien, il relève chaque semaine les incohérences — tiers sans contact,
        factures sans commande, projets sans responsable.
      </p>
      {peutGerer && (
        <button
          type="button"
          onClick={onCreer}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-outline-soft bg-surface-container-lowest px-3 py-2 text-label-md text-on-surface hover:bg-surface-container transition-colors"
        >
          <AddOutlined style={{ fontSize: 18 }} />
          Créer le premier
        </button>
      )}
    </div>
  );
}

function CarteCollaborateur({
  collaborateur,
  role,
  peutGerer,
  ouvert,
  onBasculer,
  onChange,
  base,
  lienTache,
}: {
  collaborateur: Collaborateur;
  role: string;
  peutGerer: boolean;
  ouvert: boolean;
  onBasculer: () => void;
  onChange: () => Promise<void>;
  base?: string;
  lienTache?: (taskId: number) => string;
}) {
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [enVol, setEnVol] = useState<number | null>(null);
  const [souci, setSouci] = useState<string | null>(null);
  const [tacheEditee, setTacheEditee] = useState<TacheRecurrente | "nouvelle" | null>(null);
  const [profilEdite, setProfilEdite] = useState(false);
  const [ponctuelle, setPonctuelle] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("profil");
  const { confirmer, dialogue } = useConfirmSuppression();

  const charger = useCallback(async () => {
    setMissions(await listerMissions(collaborateur.id, base));
  }, [collaborateur.id, base]);

  useEffect(() => {
    if (ouvert && missions === null) void charger().catch(() => setMissions([]));
  }, [ouvert, missions, charger]);

  // Une mission dure des dizaines de secondes. Sans ce suivi, le bouton
  // paraîtrait sans effet jusqu'au prochain rechargement de la page.
  useEffect(() => {
    if (enVol === null) return;
    const minuteur = setInterval(async () => {
      try {
        const mission = await lireMission(enVol, base);
        if (tourFini(mission.statut)) {
          setEnVol(null);
          await charger();
          await onChange();
        }
      } catch {
        setEnVol(null);
      }
    }, RYTHME_SUIVI_MS);
    return () => clearInterval(minuteur);
  }, [enVol, base, charger, onChange]);

  async function faireAgir(corps: { tache_id?: number; invite?: string }) {
    setSouci(null);
    try {
      const mission = await lancerMission(collaborateur.id, corps, base);
      setEnVol(mission.id);
      if (!ouvert) onBasculer();
      else await charger();
    } catch (err) {
      setSouci(err instanceof Error ? err.message : "Impossible de lancer la mission");
    }
  }

  async function basculerActif(actif: boolean) {
    setSouci(null);
    try {
      await modifierCollaborateur(collaborateur.id, { actif }, base);
      await onChange();
    } catch (err) {
      setSouci(err instanceof Error ? err.message : "Modification impossible");
    }
  }

  function retirerTache(tache: TacheRecurrente) {
    confirmer({
      title: `Supprimer « ${tache.nom} » ?`,
      message:
        "Les comptes rendus qu'elle a déjà produits sont conservés — seul le travail à venir disparaît.",
      action: async () => {
        try {
          await supprimerTache(collaborateur.id, tache.id, base);
          await onChange();
        } catch (err) {
          setSouci(err instanceof Error ? err.message : "Suppression impossible");
        }
      },
    });
  }

  const sansTache = collaborateur.taches.length === 0;

  return (
    <li className="rounded-2xl border border-outline-soft bg-surface-container-lowest">
      <div className="flex items-center gap-3 p-4">
        <span
          className={`flex-none grid place-items-center w-9 h-9 rounded-full ${
            collaborateur.actif ? "bg-primary/10 text-primary" : "bg-surface-container text-outline"
          }`}
        >
          <SmartToyOutlined style={{ fontSize: 20 }} />
        </span>

        <button
          type="button"
          onClick={onBasculer}
          className="flex-1 min-w-0 text-left"
          aria-expanded={ouvert}
        >
          <span className="block text-body-md text-on-surface truncate">
            {collaborateur.nom}
          </span>
          <span className="block text-body-sm text-on-surface-variant truncate">
            {role} · {resumeDesTaches(collaborateur.taches)}
          </span>
        </button>

        {enVol !== null && (
          <span className="flex-none text-label-sm text-tertiary">au travail…</span>
        )}

        {peutGerer && (
          <>
            <button
              type="button"
              onClick={() => setPonctuelle(true)}
              disabled={!collaborateur.actif || enVol !== null}
              className="flex-none inline-flex items-center gap-1 rounded-lg border border-outline-soft px-2.5 py-1.5 text-label-md text-on-surface hover:bg-surface-container disabled:opacity-40 transition-colors"
            >
              <PlayArrowOutlined style={{ fontSize: 16 }} />
              Lui demander
            </button>
            <Switch
              checked={collaborateur.actif}
              onChange={basculerActif}
              label={`Activer ${collaborateur.nom}`}
            />
          </>
        )}
      </div>

      {souci && <p className="px-4 pb-3 text-body-sm text-error">{souci}</p>}

      {ouvert && (
        <div className="border-t border-hairline">
          <div
            role="tablist"
            aria-label={`Réglages de ${collaborateur.nom}`}
            className="flex gap-1 overflow-x-auto border-b border-hairline px-3 pt-2"
          >
            {ONGLETS.map(({ cle, libelle, Icone }) => (
              <button
                key={cle}
                type="button"
                role="tab"
                aria-selected={onglet === cle}
                onClick={() => setOnglet(cle)}
                className={`flex-none inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-label-md transition-colors ${
                  onglet === cle
                    ? "border-b-2 border-primary text-primary"
                    : "border-b-2 border-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Icone style={{ fontSize: 16 }} />
                {libelle}
              </button>
            ))}
          </div>

          <div className="px-4 py-4">
            {onglet === "profil" && (
              <>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <p className="text-label-sm uppercase text-outline">Son profil</p>
                  {peutGerer && (
                    <button
                      type="button"
                      onClick={() => setProfilEdite(true)}
                      className="inline-flex items-center gap-1 text-label-md text-primary hover:opacity-70 transition-opacity"
                    >
                      <EditOutlined style={{ fontSize: 14 }} />
                      Modifier
                    </button>
                  )}
                </div>
                <p className="text-body-sm text-on-surface-variant whitespace-pre-wrap">
                  {collaborateur.profil ||
                    "— aucun profil : il travaillera comme un assistant quelconque."}
                </p>
              </>
            )}

            {onglet === "taches" && (
              <>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-label-sm uppercase text-outline">
                    Ses tâches récurrentes
                  </p>
                  {peutGerer && (
                    <button
                      type="button"
                      onClick={() => setTacheEditee("nouvelle")}
                      className="inline-flex items-center gap-1 text-label-md text-primary hover:opacity-70 transition-opacity"
                    >
                      <AddOutlined style={{ fontSize: 14 }} />
                      Ajouter
                    </button>
                  )}
                </div>
                {sansTache ? (
                  <p className="rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
                    Aucune tâche : <strong className="text-on-surface">il ne se réveillera
                    jamais tout seul</strong>. Vous pouvez quand même lui demander quelque
                    chose ponctuellement, ici ou depuis la boîte de réception.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {collaborateur.taches.map((t) => (
                      <LigneTache
                        key={t.id}
                        tache={t}
                        peutGerer={peutGerer}
                        occupe={!collaborateur.actif || enVol !== null}
                        onLancer={() => faireAgir({ tache_id: t.id })}
                        onEditer={() => setTacheEditee(t)}
                        onSupprimer={() => retirerTache(t)}
                        onBasculer={async (actif) => {
                          await modifierTache(collaborateur.id, t.id, { actif }, base);
                          await onChange();
                        }}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}

            {onglet === "groupes" && (
              <PanneauGroupes
                collaborateur={collaborateur}
                peutGerer={peutGerer}
                base={base}
              />
            )}

            {onglet === "delegables" && (
              <PanneauDelegables
                collaborateur={collaborateur}
                peutGerer={peutGerer}
                base={base}
              />
            )}

            {onglet === "echanges" && (
              <PanneauEchanges collaborateur={collaborateur} base={base} />
            )}

            {onglet === "passages" && (
              <>
                {missions === null ? (
                  <p className="text-body-sm text-on-surface-variant">Chargement…</p>
                ) : missions.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">
                    Il n&apos;est encore jamais passé.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {missions.map((m) => (
                      <LigneMission
                        key={m.id}
                        mission={m}
                        nomDeLaTache={
                          collaborateur.taches.find((t) => t.id === m.tache_id)?.nom ?? null
                        }
                        lienTache={lienTache}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {profilEdite && (
        <FormulaireProfil
          collaborateur={collaborateur}
          base={base}
          onClose={() => setProfilEdite(false)}
          onEnregistre={async () => {
            setProfilEdite(false);
            await onChange();
          }}
        />
      )}

      {tacheEditee !== null && (
        <FormulaireTache
          collaborateurId={collaborateur.id}
          tache={tacheEditee === "nouvelle" ? null : tacheEditee}
          base={base}
          onClose={() => setTacheEditee(null)}
          onEnregistre={async () => {
            setTacheEditee(null);
            await onChange();
          }}
        />
      )}

      {dialogue}

      {ponctuelle && (
        <FormulairePonctuel
          nom={collaborateur.nom}
          taches={collaborateur.taches}
          onClose={() => setPonctuelle(false)}
          onLancer={async (corps) => {
            setPonctuelle(false);
            await faireAgir(corps);
          }}
        />
      )}
    </li>
  );
}

function PanneauEchanges({
  collaborateur,
  base,
}: {
  collaborateur: Collaborateur;
  base?: string;
}) {
  const [echanges, setEchanges] = useState<EchangeEntreAgents[] | null>(null);
  const [souci, setSouci] = useState<string | null>(null);

  useEffect(() => {
    let vivant = true;
    listerEchanges(collaborateur.id, base)
      .then((x) => vivant && setEchanges(x))
      .catch(() => vivant && setSouci("Les échanges n'ont pas pu être chargés."));
    return () => {
      vivant = false;
    };
  }, [collaborateur.id, base]);

  if (echanges === null) {
    return <p className="text-body-sm text-on-surface-variant">{souci ?? "Chargement…"}</p>;
  }

  return (
    <>
      <p className="text-label-sm uppercase text-outline mb-1.5">
        Ce qu&apos;il dit aux autres collaborateurs
      </p>
      <p className="mb-3 text-body-sm text-on-surface-variant">
        Seulement les conversations entre collaborateurs. Vos échanges avec{" "}
        {collaborateur.nom}, et ceux de vos collègues, n&apos;apparaissent pas ici —
        cet écran surveille des agents, il ne lit pas la messagerie des gens.
      </p>

      {echanges.length === 0 ? (
        <p className="rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
          {collaborateur.nom} n&apos;a encore rien échangé avec un autre collaborateur.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {echanges.map((e) => (
            <li
              key={e.id}
              className="rounded-xl border border-outline-soft bg-surface-container-lowest p-3"
            >
              <p className="mb-2 flex items-center gap-1.5 text-body-sm font-medium text-on-surface">
                <SmartToyOutlined style={{ fontSize: 15 }} />
                {e.correspondants.map((c) => c.nom).join(", ") || "Conversation"}
              </p>
              {e.messages.length === 0 ? (
                <p className="text-body-sm text-outline">Rien encore.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {e.messages.map((m) => (
                    <li key={m.id} className="text-body-sm">
                      <span
                        className={`text-label-sm ${
                          m.de_lui ? "text-primary" : "text-on-surface-variant"
                        }`}
                      >
                        {m.auteur_nom} · {dateCourte(m.cree_le)}
                      </span>
                      {m.erreur ? (
                        <p className="flex items-start gap-1.5 text-error">
                          <ErrorOutlineOutlined style={{ fontSize: 14 }} className="mt-0.5" />
                          {m.erreur}
                        </p>
                      ) : (
                        <p className="whitespace-pre-wrap text-on-surface">{m.contenu}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function PanneauGroupes({
  collaborateur,
  peutGerer,
  base,
}: {
  collaborateur: Collaborateur;
  peutGerer: boolean;
  base?: string;
}) {
  const [groupes, setGroupes] = useState<GroupeAutorise[] | null>(null);
  const [ouvertATous, setOuvertATous] = useState(false);
  const [souci, setSouci] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<number | null>(null);

  useEffect(() => {
    let vivant = true;
    listerGroupesAutorises(collaborateur.id, base)
      .then((etat) => {
        if (!vivant) return;
        setGroupes(etat.groupes);
        setOuvertATous(etat.ouvert_a_tous);
      })
      .catch(() => vivant && setSouci("Les groupes n'ont pas pu être chargés."));
    return () => {
      vivant = false;
    };
  }, [collaborateur.id, base]);

  async function changer(groupId: number, niveau: NiveauAcces | null) {
    if (groupes === null) return;
    // L'écran envoie sa liste ENTIÈRE : le serveur n'a pas à deviner ce qui
    // a été décoché entre deux appels.
    const voulus = groupes.map((g) => (g.group_id === groupId ? { ...g, niveau } : g));
    setSouci(null);
    setEnCours(groupId);
    try {
      const etat = await reglerGroupesAutorises(
        collaborateur.id,
        voulus.map((g) => ({ group_id: g.group_id, niveau: g.niveau })),
        base
      );
      setGroupes(etat.groupes);
      setOuvertATous(etat.ouvert_a_tous);
    } catch (err) {
      setSouci(err instanceof Error ? err.message : "Le réglage n'a pas pu être enregistré.");
    } finally {
      setEnCours(null);
    }
  }

  if (groupes === null) {
    return <p className="text-body-sm text-on-surface-variant">{souci ?? "Chargement…"}</p>;
  }

  return (
    <>
      <p className="text-label-sm uppercase text-outline mb-2">
        Qui peut le faire travailler
      </p>
      <p className="mb-3 text-body-sm text-on-surface-variant">
        {collaborateur.nom} agit avec <strong className="text-on-surface">ses</strong>{" "}
        droits à lui, pas ceux de qui le sollicite. Ouvrir un groupe en écriture ne lui
        donne rien de plus — ça autorise ce groupe à se servir de ce qu&apos;il a déjà.
      </p>

      {ouvertATous && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
          <LockOutlined style={{ fontSize: 16 }} className="mt-0.5 flex-none text-outline" />
          <span>
            Aucun groupe n&apos;est réglé : <strong className="text-on-surface">tout le
            monde peut lui parler, en lecture</strong>. C&apos;est l&apos;état par défaut.
            Dès que vous réglez un groupe, les autres sont fermés.
          </span>
        </p>
      )}

      {groupes.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">
          Cet espace de travail n&apos;a aucun groupe. Créez-en un depuis Membres.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {groupes.map((g) => (
            <li key={g.group_id} className="flex items-center gap-3 py-2.5">
              <span className="flex-1 min-w-0 truncate text-body-sm text-on-surface">
                {g.nom}
              </span>
              <div
                role="radiogroup"
                aria-label={`Accès du groupe ${g.nom}`}
                className="flex-none inline-flex rounded-lg border border-outline-soft overflow-hidden"
              >
                {NIVEAUX.map((n) => (
                  <button
                    key={n.libelle}
                    type="button"
                    role="radio"
                    aria-checked={g.niveau === n.valeur}
                    title={`${g.nom} ${n.aide}`}
                    disabled={!peutGerer || enCours === g.group_id}
                    onClick={() => changer(g.group_id, n.valeur)}
                    className={`px-2.5 py-1 text-label-md transition-colors disabled:opacity-40 ${
                      g.niveau === n.valeur
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {n.libelle}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-label-sm text-outline">
        Un collaborateur n&apos;écrit jamais sur un premier message : il propose
        d&apos;abord, et n&apos;agit qu&apos;une fois qu&apos;on lui a répondu.
      </p>

      {souci && <p className="mt-2 text-body-sm text-error">{souci}</p>}
    </>
  );
}

function PanneauDelegables({
  collaborateur,
  peutGerer,
  base,
}: {
  collaborateur: Collaborateur;
  peutGerer: boolean;
  base?: string;
}) {
  const [groupes, setGroupes] = useState<GroupeDelegable[] | null>(null);
  const [souci, setSouci] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<number | null>(null);

  useEffect(() => {
    let vivant = true;
    listerDelegables(collaborateur.id, base)
      .then((etat) => vivant && setGroupes(etat.groupes))
      .catch(() => vivant && setSouci("Les groupes n'ont pas pu être chargés."));
    return () => {
      vivant = false;
    };
  }, [collaborateur.id, base]);

  async function basculer(groupId: number, delegable: boolean) {
    if (groupes === null) return;
    const voulus = groupes.map((g) => (g.group_id === groupId ? { ...g, delegable } : g));
    setSouci(null);
    setEnCours(groupId);
    try {
      const etat = await reglerDelegables(
        collaborateur.id,
        voulus.filter((g) => g.delegable).map((g) => g.group_id),
        base
      );
      setGroupes(etat.groupes);
    } catch (err) {
      setSouci(err instanceof Error ? err.message : "Le réglage n'a pas pu être enregistré.");
    } finally {
      setEnCours(null);
    }
  }

  if (groupes === null) {
    return <p className="text-body-sm text-on-surface-variant">{souci ?? "Chargement…"}</p>;
  }

  const ouverts = groupes.filter((g) => g.delegable).length;

  return (
    <>
      <p className="text-label-sm uppercase text-outline mb-2">
        Ce qu&apos;il peut accorder à un agent qu&apos;il crée
      </p>
      <p className="mb-3 text-body-sm text-on-surface-variant">
        Un collaborateur qui en crée un autre choisit ses groupes, donc ses droits.{" "}
        <strong className="text-on-surface">Il n&apos;a pas à les détenir lui-même</strong> :
        exiger qu&apos;il les cumule ferait du compte le plus sensible de l&apos;espace celui
        qui voit tout pour n&apos;avoir le droit de rien faire seul.
      </p>

      {ouverts === 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
          <LockOutlined style={{ fontSize: 16 }} className="mt-0.5 flex-none text-outline" />
          <span>
            Rien d&apos;ouvert : il ne peut créer qu&apos;un agent{" "}
            <strong className="text-on-surface">sans aucun groupe</strong>, donc sans
            aucun droit. Utile pour préparer la coquille — inoffensif par construction.
          </span>
        </p>
      )}

      {groupes.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">
          Cet espace de travail n&apos;a aucun groupe. Créez-en un depuis Membres.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {groupes.map((g) => (
            <li key={g.group_id} className="flex items-center gap-3 py-2.5">
              <span className="flex-1 min-w-0 truncate text-body-sm text-on-surface">
                {g.nom}
              </span>
              <Switch
                checked={g.delegable}
                disabled={!peutGerer || enCours === g.group_id}
                onChange={(valeur) => basculer(g.group_id, valeur)}
                label={`${collaborateur.nom} peut accorder le groupe ${g.nom}`}
              />
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-label-sm text-outline">
        Ne sert qu&apos;aux collaborateurs qui ont le droit de recruter. Un groupe qu&apos;on
        ne lui a pas ouvert est REFUSÉ, pas rogné en silence : un agent à qui l&apos;on
        retire la moitié de sa demande croirait avoir réussi.
      </p>

      {souci && <p className="mt-2 text-body-sm text-error">{souci}</p>}
    </>
  );
}

function LigneTache({
  tache,
  peutGerer,
  occupe,
  onLancer,
  onEditer,
  onSupprimer,
  onBasculer,
}: {
  tache: TacheRecurrente;
  peutGerer: boolean;
  occupe: boolean;
  onLancer: () => void;
  onEditer: () => void;
  onSupprimer: () => void;
  onBasculer: (actif: boolean) => Promise<void>;
}) {
  return (
    <li className="flex items-center gap-2 rounded-xl bg-surface-container-low px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className={`truncate text-body-sm ${tache.actif ? "text-on-surface" : "text-outline"}`}>
          {tache.nom}
        </p>
        <p className="truncate text-label-sm text-on-surface-variant">
          {quand(tache)} · dernier passage&nbsp;: {dateCourte(tache.dernier_passage)}
        </p>
      </div>
      {peutGerer && (
        <>
          <button
            type="button"
            onClick={onLancer}
            disabled={occupe}
            title="Faire passer maintenant"
            className="flex-none rounded-lg border border-outline-soft p-1.5 text-on-surface hover:bg-surface-container disabled:opacity-40 transition-colors"
          >
            <PlayArrowOutlined style={{ fontSize: 16 }} />
          </button>
          <button
            type="button"
            onClick={onEditer}
            title="Modifier"
            className="flex-none rounded-lg border border-outline-soft p-1.5 text-on-surface hover:bg-surface-container transition-colors"
          >
            <EditOutlined style={{ fontSize: 16 }} />
          </button>
          <button
            type="button"
            onClick={onSupprimer}
            title="Supprimer"
            className="flex-none rounded-lg border border-outline-soft p-1.5 text-on-surface-variant hover:bg-error-container hover:text-error transition-colors"
          >
            <DeleteOutlineOutlined style={{ fontSize: 16 }} />
          </button>
          <Switch
            checked={tache.actif}
            onChange={(v) => void onBasculer(v)}
            label={`Activer ${tache.nom}`}
          />
        </>
      )}
    </li>
  );
}

function LigneMission({
  mission,
  nomDeLaTache,
  lienTache,
}: {
  mission: Mission;
  nomDeLaTache: string | null;
  lienTache?: (taskId: number) => string;
}) {
  return (
    <li className="rounded-xl bg-surface-container-low p-3">
      <div className="flex flex-wrap items-center gap-2 mb-1.5">
        <span className={`rounded-full px-2 py-0.5 text-label-sm ${TEINTE_STATUT[mission.statut]}`}>
          {LIBELLE_STATUT[mission.statut]}
        </span>
        {nomDeLaTache && (
          <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">
            {nomDeLaTache}
          </span>
        )}
        <span className="text-label-sm text-on-surface-variant">
          {dateCourte(mission.terminee_le ?? mission.cree_le)}
          {ORIGINE[mission.declencheur]}
          {mission.continue_la_mission_id !== null && " · reprise après attente"}
        </span>
        {/* LE CHEMIN VERS LE TRAVAIL LAISSÉ DERRIÈRE. Ces tâches tombent
            dans le bac du workspace, absent de la liste des projets : sans
            ce lien, on ne les trouvait qu'en fouillant tout l'espace. */}
        {mission.suivi_task_id !== null && lienTache && (
          <a
            href={lienTache(mission.suivi_task_id)}
            className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-primary hover:bg-surface-container-low"
          >
            Voir la tâche
          </a>
        )}
      </div>
      {mission.erreur ? (
        <p className="text-body-sm text-error">{mission.erreur}</p>
      ) : mission.compte_rendu ? (
        <div className="text-body-sm text-on-surface">
          <Markdown texte={mission.compte_rendu} />
        </div>
      ) : (
        <p className="text-body-sm text-on-surface-variant">Pas encore de compte rendu.</p>
      )}
      {mission.outils_appeles.length > 0 && (
        <p className="mt-2 text-label-sm text-outline">
          Outils employés&nbsp;: {mission.outils_appeles.join(", ")}
        </p>
      )}
    </li>
  );
}

// ─── les formulaires ─────────────────────────────────────────────────────────

function FormulaireCollaborateur({
  roles,
  base,
  onClose,
  onCree,
}: {
  roles: RoleCollaborateur[];
  base?: string;
  onClose: () => void;
  onCree: () => Promise<void>;
}) {
  const [nom, setNom] = useState("");
  const [cle, setCle] = useState("");
  const [role, setRole] = useState(metierDeDepart(roles));
  const [profil, setProfil] = useState(PROFILS[metierDeDepart(roles)] ?? "");
  // Vrai dès que la personne a écrit : on ne remplace jamais son texte en
  // changeant de métier, même si le gabarit d'origine n'a pas été touché.
  const [profilTouche, setProfilTouche] = useState(false);
  const [cleTouchee, setCleTouchee] = useState(false);
  const [avecTaches, setAvecTaches] = useState(true);

  const suggerees = TACHES_SUGGEREES[role] ?? [];
  // Les métiers viennent du service, les gabarits vivent ici : rien ne relie
  // les deux listes. Le dire vaut mieux que de rendre un champ vide, qu'on
  // prendrait pour un écran qui n'a pas fini de charger.
  const sansGabarit = !PROFILS[role];

  function choisirRole(nouveau: string) {
    setRole(nouveau);
    if (!profilTouche) setProfil(PROFILS[nouveau] ?? "");
  }

  // La clé suit le nom tant qu'on n'y a pas touché : elle ne change plus
  // après la création, et la faire saisir deux fois est le plus sûr moyen
  // d'obtenir une faute de frappe définitive.
  function nommer(valeur: string) {
    setNom(valeur);
    if (!cleTouchee) setCle(enCle(valeur));
  }

  return (
    <FormDrawer
      title="Nouveau collaborateur"
      submitLabel="Créer"
      onClose={onClose}
      onSubmit={async () => {
        // AVANT l'appel : le service refuserait en 422, et un 422 ne dit rien
        // à qui remplit le formulaire.
        const souci = souciDeLaCle(cle);
        if (souci) throw new Error(souci);

        const cree = await creerCollaborateur(
          {
            cle: cle.trim().toLowerCase(),
            nom: nom.trim(),
            role,
            profil,
            group_ids: [],
          },
          base
        );
        // Les tâches APRÈS le compte : si l'une d'elles échoue, le
        // collaborateur existe quand même et se complète à l'écran. L'inverse
        // — des tâches sans collaborateur — n'a aucun rattrapage.
        if (avecTaches) {
          for (const t of suggerees) {
            await creerTache(
              cree.id,
              {
                nom: t.nom,
                consigne: t.consigne,
                cadence: t.cadence,
                heure: t.heure,
                jour: t.jour ?? null,
              },
              base
            ).catch(() => undefined);
          }
        }
        await onCree();
      }}
    >
      <div className="flex flex-col gap-4">
        <FormField label="Nom">
          <input
            className={FORM_CONTROL}
            value={nom}
            onChange={(e) => nommer(e.target.value)}
            placeholder="Contrôleur interne"
            required
          />
        </FormField>

        <FormField label="Clé">
          <input
            className={FORM_CONTROL}
            value={cle}
            onChange={(e) => {
              setCle(e.target.value);
              setCleTouchee(true);
            }}
            placeholder="controleur"
            pattern="[a-zA-Z][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]"
            minLength={CLE_MIN}
            maxLength={CLE_MAX}
            required
          />
          <p className="mt-1 text-label-sm text-outline">
            Elle devient son adresse interne et ne change plus. Trois caractères au
            moins — « dg » est refusé, « dg-ia » passe. Lettres, chiffres et tirets.
          </p>
        </FormField>

        <FormField label="Métier">
          <select
            className={FORM_CONTROL}
            value={role}
            onChange={(e) => choisirRole(e.target.value)}
          >
            {roles.map((r) => (
              <option key={r.cle} value={r.cle}>
                {r.libelle}
              </option>
            ))}
          </select>
          <p className="mt-1 text-label-sm text-outline">
            Le métier borne les applications qu&apos;il peut regarder, et c&apos;est une
            mesure de sûreté — pas une description. Le profil ci-dessous dit comment il
            travaille ; il ne peut pas lui ouvrir une porte que le métier ferme.
          </p>
        </FormField>

        <FormField label="Son profil">
          <textarea
            className={`${FORM_CONTROL} min-h-[240px] font-body-md`}
            value={profil}
            onChange={(e) => {
              setProfil(e.target.value);
              setProfilTouche(true);
            }}
          />
          <p className="mt-1 text-label-sm text-outline">
            Qui il est et comment il travaille. Il le relit chaque fois qu&apos;il
            travaille — à l&apos;heure dite comme quand on lui écrit.
          </p>
          {sansGabarit && (
            <p className="mt-1 text-label-sm text-error">
              Aucun texte de départ pour ce métier : écrivez le sien. Un profil vide
              part quand même, et le collaborateur travaillera sans savoir qui il est.
            </p>
          )}
        </FormField>

        {suggerees.length > 0 && (
          <label className="flex items-start gap-2.5 rounded-xl bg-surface-container-low p-3">
            <input
              type="checkbox"
              checked={avecTaches}
              onChange={(e) => setAvecTaches(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-body-sm text-on-surface-variant">
              Créer aussi{" "}
              {suggerees.length === 1 ? "sa tâche de départ" : `ses ${suggerees.length} tâches de départ`}{" "}
              : {suggerees.map((t) => `${t.nom} (${quand({ ...t, jour: t.jour ?? null }).toLowerCase()})`).join(", ")}.
              Elles se modifient ensuite une par une.
            </span>
          </label>
        )}

        <p className="rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
          Il naît <strong className="text-on-surface">sans aucun droit</strong>. Pour
          qu&apos;il voie quelque chose, ajoutez-le à un groupe depuis Membres — il y
          apparaît comme n&apos;importe quel membre.
        </p>
      </div>
    </FormDrawer>
  );
}

function FormulaireProfil({
  collaborateur,
  base,
  onClose,
  onEnregistre,
}: {
  collaborateur: Collaborateur;
  base?: string;
  onClose: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const [nom, setNom] = useState(collaborateur.nom);
  const [profil, setProfil] = useState(collaborateur.profil);

  return (
    <FormDrawer
      title={`Profil de ${collaborateur.nom}`}
      submitLabel="Enregistrer"
      onClose={onClose}
      onSubmit={async () => {
        await modifierCollaborateur(collaborateur.id, { nom: nom.trim(), profil }, base);
        await onEnregistre();
      }}
    >
      <div className="flex flex-col gap-4">
        <FormField label="Nom">
          <input
            className={FORM_CONTROL}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            required
          />
        </FormField>
        <FormField label="Son profil">
          <textarea
            className={`${FORM_CONTROL} min-h-[280px] font-body-md`}
            value={profil}
            onChange={(e) => setProfil(e.target.value)}
          />
          <p className="mt-1 text-label-sm text-outline">
            Le profil dit QUI il est, pas ce qu&apos;il a le droit de faire. Promettre
            ici qu&apos;il « crée » ou « modifie » ne lui en donne pas le moyen : ce sont
            les <strong className="text-on-surface-variant">groupes autorisés</strong> qui
            décident, et il n&apos;écrit jamais sans qu&apos;on le lui ait demandé. Le
            profil ne lève aucune règle du moteur — il travaille seul, et doit dire ce
            qu&apos;il n&apos;a pas pu vérifier.
          </p>
        </FormField>
      </div>
    </FormDrawer>
  );
}

function FormulaireTache({
  collaborateurId,
  tache,
  base,
  onClose,
  onEnregistre,
}: {
  collaborateurId: number;
  tache: TacheRecurrente | null;
  base?: string;
  onClose: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const [nom, setNom] = useState(tache?.nom ?? "");
  const [consigne, setConsigne] = useState(tache?.consigne ?? "");
  const [cadence, setCadence] = useState(tache?.cadence ?? "QUOTIDIENNE");
  const [heure, setHeure] = useState(tache?.heure ?? 7);
  const [jour, setJour] = useState(tache?.jour ?? 0);

  return (
    <FormDrawer
      title={tache ? `Modifier « ${tache.nom} »` : "Nouvelle tâche"}
      submitLabel={tache ? "Enregistrer" : "Ajouter"}
      onClose={onClose}
      onSubmit={async () => {
        const corps = {
          nom: nom.trim(),
          consigne,
          cadence,
          heure,
          jour: cadence === "HEBDOMADAIRE" ? jour : null,
        };
        if (tache) await modifierTache(collaborateurId, tache.id, corps, base);
        else await creerTache(collaborateurId, corps, base);
        await onEnregistre();
      }}
    >
      <div className="flex flex-col gap-4">
        <FormField label="Nom de la tâche">
          <input
            className={FORM_CONTROL}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Clôture du soir"
            maxLength={120}
          />
          <p className="mt-1 text-label-sm text-outline">
            Pour vous repérer dans la liste. Il ne le lit pas. Laissé vide, la première
            ligne de la consigne fera l&apos;affaire.
          </p>
        </FormField>

        <FormField label="Ce qu'il doit faire">
          <textarea
            className={`${FORM_CONTROL} min-h-[220px] font-body-md`}
            value={consigne}
            onChange={(e) => setConsigne(e.target.value)}
            required
          />
          <p className="mt-1 text-label-sm text-outline">
            Dites ce qu&apos;il regarde et ce qu&apos;il rapporte. C&apos;est ce texte
            qui part, tel quel, à chaque passage.
          </p>
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Quand">
            <select
              className={FORM_CONTROL}
              value={cadence}
              onChange={(e) => setCadence(e.target.value as TacheRecurrente["cadence"])}
            >
              <option value="MANUELLE">À la demande</option>
              <option value="QUOTIDIENNE">Tous les jours</option>
              <option value="HEBDOMADAIRE">Chaque semaine</option>
            </select>
          </FormField>

          {cadence !== "MANUELLE" && (
            <FormField label="À partir de">
              <select
                className={FORM_CONTROL}
                value={heure}
                onChange={(e) => setHeure(Number(e.target.value))}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, "0")} h
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </div>

        {cadence === "HEBDOMADAIRE" && (
          <FormField label="Jour">
            <select
              className={FORM_CONTROL}
              value={jour}
              onChange={(e) => setJour(Number(e.target.value))}
            >
              {JOURS.map((libelle, index) => (
                <option key={libelle} value={index}>
                  {libelle.charAt(0).toUpperCase() + libelle.slice(1)}
                </option>
              ))}
            </select>
          </FormField>
        )}
      </div>
    </FormDrawer>
  );
}

function FormulairePonctuel({
  nom,
  taches,
  onClose,
  onLancer,
}: {
  nom: string;
  taches: TacheRecurrente[];
  onClose: () => void;
  onLancer: (corps: { tache_id?: number; invite?: string }) => Promise<void>;
}) {
  const [choix, setChoix] = useState<string>(taches[0] ? String(taches[0].id) : "libre");
  const [invite, setInvite] = useState("");

  return (
    <FormDrawer
      title={`Demander à ${nom}`}
      submitLabel="Lancer"
      onClose={onClose}
      onSubmit={async () => {
        if (choix === "libre") {
          if (!invite.trim()) throw new Error("Écrivez ce qu'il doit faire.");
          await onLancer({ invite: invite.trim() });
        } else {
          await onLancer({ tache_id: Number(choix) });
        }
      }}
    >
      <div className="flex flex-col gap-4">
        <FormField label="Quoi">
          <select
            className={FORM_CONTROL}
            value={choix}
            onChange={(e) => setChoix(e.target.value)}
          >
            {taches.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.nom}
              </option>
            ))}
            <option value="libre">Autre chose…</option>
          </select>
        </FormField>

        {choix === "libre" && (
          <FormField label="Ce qu'il doit faire">
            <textarea
              className={`${FORM_CONTROL} min-h-[180px] font-body-md`}
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
              placeholder="Vérifie les écritures du mois de septembre et dis-moi lesquelles ne sont pas lettrées."
            />
            <p className="mt-1 text-label-sm text-outline">
              Une fois, maintenant. Rien n&apos;est enregistré : pour un travail qui
              revient, créez une tâche.
            </p>
          </FormField>
        )}
      </div>
    </FormDrawer>
  );
}
