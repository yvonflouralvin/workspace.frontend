"use client";

import { useEffect, useState } from "react";
import { AddOutlined, BadgeOutlined, EditOutlined, Inventory2Outlined, UnarchiveOutlined } from "@mui/icons-material";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { RightDrawer } from "@repo/ui/RightDrawer";
import { useConfirmSuppression } from "@repo/ui/hooks/useConfirmSuppression";
import { DashboardShell } from "@/components/DashboardShell";
import {
  ApiError,
  createFonction,
  listFonctions,
  setFonctionArchivee,
  updateFonction,
  type Fonction,
} from "@/app/lib/api";

const INPUT = "w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

export default function FonctionsPage() {
  const { can } = usePermissions();
  const canView = can("hr.employees.view");
  const canManage = can("hr.departments.manage");

  const [archivees, setArchivees] = useState(false);
  const [fonctions, setFonctions] = useState<Fonction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edition, setEdition] = useState<{ fonction: Fonction | null } | null>(null);
  const { confirmer, dialogue } = useConfirmSuppression();

  function charger() {
    setLoading(true);
    setError(null);
    listFonctions({ archivees })
      .then(setFonctions)
      .catch(() => setError("Impossible de charger les fonctions."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canView, archivees]);

  function basculer(fonction: Fonction) {
    const archiver = fonction.archived_at === null;
    confirmer({
      title: archiver ? `Archiver « ${fonction.name} » ?` : `Réactiver « ${fonction.name} » ?`,
      message: archiver
        ? `Elle ne pourra plus être attribuée. ${fonction.effectif} agent${fonction.effectif > 1 ? "s" : ""} la ${fonction.effectif > 1 ? "gardent" : "garde"}.`
        : "Elle pourra de nouveau être attribuée.",
      confirmLabel: archiver ? "Archiver" : "Réactiver",
      action: () =>
        setFonctionArchivee(fonction.id, archiver)
          .then(() => setFonctions((liste) => liste.filter((f) => f.id !== fonction.id)))
          .catch((err) => setError(err instanceof ApiError ? err.message : "Une erreur est survenue")),
    });
  }

  return (
    <DashboardShell>
      <div className="p-4 md:p-8 max-w-[1024px] mx-auto space-y-5">
        <div className="flex items-start gap-4 flex-wrap">
          <div className="flex-1 min-w-[220px]">
            <h1 className="font-display text-headline-md text-on-surface">Fonctions</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5 max-w-[62ch]">
              Le référentiel des fonctions de l&apos;organisation. Les départements, eux, sont les
              équipes de premier niveau de l&apos;organigramme.
            </p>
          </div>
          {canManage && !archivees && (
            <button
              onClick={() => setEdition({ fonction: null })}
              className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-lg bg-primary text-on-primary text-body-sm font-semibold shadow-button hover:bg-primary-container transition-colors"
            >
              <AddOutlined style={{ fontSize: 16 }} />
              Nouvelle fonction
            </button>
          )}
        </div>

        {!canView && (
          <p className="text-body-sm text-on-surface-variant bg-surface-container rounded-xl px-4 py-3">
            Accès restreint — vous n&apos;avez pas la permission de voir le référentiel.
          </p>
        )}

        {canView && (
          <div className="inline-flex rounded-lg border border-outline-soft p-0.5 bg-surface-container-lowest">
            {[
              { valeur: false, label: "En usage" },
              { valeur: true, label: "Archivées" },
            ].map((o) => (
              <button
                key={o.label}
                onClick={() => setArchivees(o.valeur)}
                className={`h-8 px-3 rounded-md text-label-md font-semibold transition-colors ${
                  archivees === o.valeur ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}

        {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}

        {canView && loading && <p className="text-body-sm text-on-surface-variant">Chargement…</p>}

        {canView && !loading && fonctions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-on-surface-variant gap-3">
            <BadgeOutlined style={{ fontSize: 44 }} className="text-outline-variant" />
            <p className="text-body-md text-center max-w-[48ch]">
              {archivees
                ? "Aucune fonction archivée."
                : "Aucune fonction pour le moment. Ajoutez celles de votre organisation : elles servent à classer les agents et à compter les effectifs."}
            </p>
          </div>
        )}

        {canView && !loading && fonctions.length > 0 && (
          <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-hidden">
            {fonctions.map((f) => (
              <div key={f.id} className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-hairline last:border-b-0">
                <div className="flex-1 min-w-0">
                  <p className="text-body-md font-medium text-on-surface truncate">{f.name}</p>
                  {f.description && <p className="text-label-md text-outline truncate">{f.description}</p>}
                </div>
                <span className="text-label-md text-on-surface-variant tabular-nums whitespace-nowrap">
                  {f.effectif} agent{f.effectif > 1 ? "s" : ""}
                </span>
                {canManage && !archivees && (
                  <button
                    onClick={() => setEdition({ fonction: f })}
                    title="Modifier"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                  >
                    <EditOutlined style={{ fontSize: 16 }} />
                  </button>
                )}
                {canManage && (
                  <button
                    onClick={() => basculer(f)}
                    title={archivees ? "Réactiver" : "Archiver"}
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                  >
                    {archivees ? <UnarchiveOutlined style={{ fontSize: 16 }} /> : <Inventory2Outlined style={{ fontSize: 16 }} />}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {edition && (
        <FonctionDrawer
          fonction={edition.fonction}
          onClose={() => setEdition(null)}
          onSaved={(f) =>
            setFonctions((liste) =>
              edition.fonction
                ? liste.map((x) => (x.id === f.id ? f : x))
                : [...liste, f].sort((a, b) => a.name.localeCompare(b.name))
            )
          }
        />
      )}
      {dialogue}
    </DashboardShell>
  );
}

function FonctionDrawer({
  fonction,
  onClose,
  onSaved,
}: {
  fonction: Fonction | null;
  onClose: () => void;
  onSaved: (f: Fonction) => void;
}) {
  const [name, setName] = useState(fonction?.name ?? "");
  const [description, setDescription] = useState(fonction?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = { name, description: description || null };
      onSaved(fonction ? await updateFonction(fonction.id, data) : await createFonction(data));
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={fonction ? `Modifier « ${fonction.name} »` : "Nouvelle fonction"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <div className="space-y-1">
          <label className="text-sm font-medium text-on-surface">Nom</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT} placeholder="Comptable" />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium text-on-surface">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={INPUT} />
        </div>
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
