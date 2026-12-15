"use client";

import { useEffect, useState } from "react";
import { RightDrawer } from "@repo/ui/RightDrawer";
import { useConfirmSuppression } from "@repo/ui/hooks/useConfirmSuppression";
import { AddOutlined, DeleteOutlined, EditOutlined } from "@mui/icons-material";
import {
  ApiError,
  createEvenement,
  deleteEvenement,
  enregistrerDepart,
  listCarriereAgent,
  updateEvenement,
  type EvenementCarriere,
  type EvenementInput,
  type ReferencesCarriere,
} from "@/app/lib/api";
import { formatDate, isoDuJour } from "@/app/lib/dates";

const INPUT = "w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

const TEINTE: Record<string, string> = {
  EVALUATION: "bg-primary/10 text-primary",
  FORMATION: "bg-member-active-container text-member-active",
  SANCTION: "bg-error-container/60 text-error",
  DEPART: "bg-locked-container text-on-surface",
};

function erreur(err: unknown) {
  return err instanceof ApiError ? err.message : "Une erreur est survenue";
}

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium text-on-surface">{label}</label>
      {children}
    </div>
  );
}

/** L'onglet « Carrière » de la fiche : évaluations, formations, sanctions et
 *  départ, dans l'ordre où ils sont arrivés. */
export function EmployeeCarriere({
  employeeId,
  canManage,
  refs,
}: {
  employeeId: number;
  canManage: boolean;
  refs: ReferencesCarriere | null;
}) {
  const [evenements, setEvenements] = useState<EvenementCarriere[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formulaire, setFormulaire] = useState<{ evenement?: EvenementCarriere } | null>(null);
  const { confirmer, dialogue } = useConfirmSuppression();

  useEffect(() => {
    listCarriereAgent(employeeId)
      .then(setEvenements)
      .catch((err) => {
        setError(erreur(err));
        setEvenements([]);
      });
  }, [employeeId]);

  function supprimer(ev: EvenementCarriere) {
    confirmer({
      title: "Supprimer cet enregistrement ?",
      message: `${ev.type_libelle} — ${ev.intitule}, du ${formatDate(ev.date_debut)}.`,
      action: () =>
        deleteEvenement(ev.id)
          .then(() => setEvenements((l) => (l ?? []).filter((x) => x.id !== ev.id)))
          .catch((err) => setError(erreur(err))),
    });
  }

  function enregistre(ev: EvenementCarriere) {
    setEvenements((l) => {
      const reste = (l ?? []).filter((x) => x.id !== ev.id);
      return [ev, ...reste].sort((a, b) => b.date_debut.localeCompare(a.date_debut));
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-body-sm text-on-surface-variant">
          Évaluations, formations, sanctions et départ de l&apos;agent.
        </p>
        {canManage && refs && (
          <button
            onClick={() => setFormulaire({})}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-on-primary text-body-sm font-semibold"
          >
            <AddOutlined style={{ fontSize: 16 }} />
            Nouveau
          </button>
        )}
      </div>

      {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
      {evenements === null && <p className="text-body-sm text-on-surface-variant">Chargement…</p>}
      {evenements?.length === 0 && (
        <p className="text-body-sm text-on-surface-variant">Rien d&apos;enregistré pour le moment.</p>
      )}

      {evenements && evenements.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {evenements.map((ev) => (
            <li
              key={ev.id}
              className="flex items-start gap-3 rounded-xl border border-outline-soft bg-surface-container-lowest p-3"
            >
              <span className={`flex-none rounded-full px-2.5 py-1 text-label-md font-semibold ${TEINTE[ev.type_evenement] ?? ""}`}>
                {ev.type_libelle}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-body-sm font-medium text-on-surface break-words">{ev.intitule}</p>
                <p className="text-label-md text-outline">
                  {ev.categorie_libelle} · {formatDate(ev.date_debut)}
                  {ev.date_fin ? ` → ${formatDate(ev.date_fin)}` : ""}
                  {ev.organisme ? ` · ${ev.organisme}` : ""}
                  {ev.resultat_libelle ? ` · ${ev.resultat_libelle}` : ""}
                </p>
                {ev.commentaire && (
                  <p className="text-body-sm text-on-surface-variant mt-1 whitespace-pre-line">{ev.commentaire}</p>
                )}
              </div>
              {canManage && ev.type_evenement !== "DEPART" && (
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setFormulaire({ evenement: ev })}
                    title="Modifier"
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-soft text-on-surface-variant hover:bg-surface-container"
                  >
                    <EditOutlined style={{ fontSize: 16 }} />
                  </button>
                  <button
                    onClick={() => supprimer(ev)}
                    title="Supprimer"
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-soft text-on-surface-variant hover:text-error hover:bg-error-container/40"
                  >
                    <DeleteOutlined style={{ fontSize: 16 }} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {formulaire && refs && (
        <EvenementDrawer
          employeeId={employeeId}
          refs={refs}
          evenement={formulaire.evenement}
          onClose={() => setFormulaire(null)}
          onSaved={enregistre}
        />
      )}
      {dialogue}
    </div>
  );
}

function EvenementDrawer({
  employeeId,
  refs,
  evenement,
  onClose,
  onSaved,
}: {
  employeeId: number;
  refs: ReferencesCarriere;
  evenement?: EvenementCarriere;
  onClose: () => void;
  onSaved: (ev: EvenementCarriere) => void;
}) {
  const [f, setF] = useState<EvenementInput>(() =>
    evenement
      ? {
          type_evenement: evenement.type_evenement as EvenementInput["type_evenement"],
          categorie: evenement.categorie,
          intitule: evenement.intitule,
          date_debut: evenement.date_debut,
          date_fin: evenement.date_fin,
          resultat: evenement.resultat,
          organisme: evenement.organisme,
          commentaire: evenement.commentaire,
        }
      : {
          type_evenement: "EVALUATION",
          categorie: refs.categories.EVALUATION[0]?.value ?? "",
          intitule: "",
          date_debut: isoDuJour(),
        }
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resultats =
    f.type_evenement === "EVALUATION"
      ? refs.appreciations
      : f.type_evenement === "FORMATION"
        ? refs.statuts_formation
        : [];

  function changerType(type: EvenementInput["type_evenement"]) {
    setF((x) => ({ ...x, type_evenement: type, categorie: refs.categories[type][0]?.value ?? "", resultat: null }));
  }

  function set<K extends keyof EvenementInput>(cle: K, valeur: EvenementInput[K]) {
    setF((x) => ({ ...x, [cle]: valeur }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const corps = { ...f, date_fin: f.date_fin || null, resultat: f.resultat || null };
      if (evenement) {
        const { categorie, intitule, date_debut, date_fin, resultat, organisme, commentaire } = corps;
        onSaved(
          await updateEvenement(evenement.id, { categorie, intitule, date_debut, date_fin, resultat, organisme, commentaire })
        );
      } else {
        onSaved(await createEvenement(employeeId, corps));
      }
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  const libelleIntitule =
    f.type_evenement === "FORMATION" ? "Intitulé de la formation" : f.type_evenement === "SANCTION" ? "Motif" : "Intitulé";

  return (
    <RightDrawer title={evenement ? "Modifier" : "Nouvel enregistrement"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}

        {!evenement && (
          <Champ label="Type">
            <select
              value={f.type_evenement}
              onChange={(e) => changerType(e.target.value as EvenementInput["type_evenement"])}
              className={INPUT}
            >
              {refs.types
                .filter((t) => t.value !== "DEPART")
                .map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
            </select>
          </Champ>
        )}
        <Champ label="Catégorie">
          <select value={f.categorie} onChange={(e) => set("categorie", e.target.value)} className={INPUT}>
            {refs.categories[f.type_evenement].map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Champ>
        <Champ label={libelleIntitule}>
          <input required value={f.intitule} onChange={(e) => set("intitule", e.target.value)} className={INPUT} />
        </Champ>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label={f.type_evenement === "FORMATION" ? "Début" : "Date"}>
            <input type="date" required value={f.date_debut} onChange={(e) => set("date_debut", e.target.value)} className={INPUT} />
          </Champ>
          {f.type_evenement !== "EVALUATION" && (
            <Champ label={f.type_evenement === "FORMATION" ? "Fin" : "Jusqu'au (mise à pied)"}>
              <input type="date" value={f.date_fin ?? ""} onChange={(e) => set("date_fin", e.target.value)} className={INPUT} />
            </Champ>
          )}
        </div>
        {f.type_evenement === "FORMATION" && (
          <Champ label="Organisme">
            <input value={f.organisme ?? ""} onChange={(e) => set("organisme", e.target.value || null)} className={INPUT} />
          </Champ>
        )}
        {resultats.length > 0 && (
          <Champ label={f.type_evenement === "EVALUATION" ? "Appréciation" : "Statut"}>
            <select value={f.resultat ?? ""} onChange={(e) => set("resultat", e.target.value || null)} className={INPUT}>
              <option value="">—</option>
              {resultats.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Champ>
        )}
        <Champ label="Commentaire">
          <textarea
            rows={4}
            value={f.commentaire ?? ""}
            onChange={(e) => set("commentaire", e.target.value || null)}
            className={INPUT}
          />
        </Champ>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors">
            Annuler
          </button>
          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl text-sm font-medium bg-primary text-on-primary disabled:opacity-50">
            {submitting ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </RightDrawer>
  );
}

/** Enregistrer un départ : consigne le motif et archive le dossier, en un geste. */
export function DepartDrawer({
  employeeName,
  employeeId,
  refs,
  onClose,
  onDone,
}: {
  employeeName: string;
  employeeId: number;
  refs: ReferencesCarriere;
  onClose: () => void;
  onDone: () => void;
}) {
  const [categorie, setCategorie] = useState(refs.categories.DEPART[0]?.value ?? "");
  const [date, setDate] = useState(isoDuJour());
  const [commentaire, setCommentaire] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await enregistrerDepart(employeeId, { categorie, date_depart: date, commentaire: commentaire || null });
      onDone();
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={`Départ de ${employeeName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <p className="text-body-sm text-on-surface-variant">
          Le départ est consigné dans le parcours de l&apos;agent et son dossier est archivé : il sort des
          listes et des effectifs. Rien n&apos;est effacé, et désarchiver le dossier le réintègre.
        </p>
        <Champ label="Motif du départ">
          <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={INPUT}>
            {refs.categories.DEPART.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Champ>
        <Champ label="Date du départ">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} />
        </Champ>
        <Champ label="Commentaire">
          <textarea rows={3} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} className={INPUT} />
        </Champ>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors">
            Annuler
          </button>
          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl text-sm font-medium bg-primary text-on-primary disabled:opacity-50">
            {submitting ? "Enregistrement…" : "Enregistrer le départ"}
          </button>
        </div>
      </form>
    </RightDrawer>
  );
}
