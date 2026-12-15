"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TimelineOutlined } from "@mui/icons-material";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { DashboardShell } from "@/components/DashboardShell";
import { ApiError, listEvenements, type EvenementCarriere, type TypeEvenement } from "@/app/lib/api";
import { formatDate } from "@/app/lib/dates";

const TYPES: { value: TypeEvenement | ""; label: string }[] = [
  { value: "", label: "Tout" },
  { value: "EVALUATION", label: "Évaluations" },
  { value: "FORMATION", label: "Formations" },
  { value: "SANCTION", label: "Sanctions" },
  { value: "DEPART", label: "Départs" },
];

/** Vue d'ensemble : ce qui s'est passé dans l'année, tous agents confondus.
 *  On enregistre depuis la fiche de l'agent, onglet « Carrière ». */
export default function CarrierePage() {
  const { can } = usePermissions();
  const canView = can("hr.careers.view");
  const anneeCourante = new Date().getFullYear();

  const [type, setType] = useState<TypeEvenement | "">("");
  const [annee, setAnnee] = useState(anneeCourante);
  const [evenements, setEvenements] = useState<EvenementCarriere[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canView) return;
    listEvenements(type, annee)
      .then(setEvenements)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Une erreur est survenue"))
      .finally(() => setLoading(false));
  }, [canView, type, annee]);

  return (
    <DashboardShell>
      <div className="p-4 md:p-8 max-w-[1024px] mx-auto space-y-5">
        <div>
          <h1 className="font-display text-headline-md text-on-surface">Carrière</h1>
          <p className="text-body-md text-on-surface-variant mt-0.5 max-w-[62ch]">
            Évaluations, formations, sanctions et départs de l&apos;année. On les enregistre depuis la fiche
            de l&apos;agent, onglet « Carrière ».
          </p>
        </div>

        {!canView && (
          <p className="text-body-sm text-on-surface-variant bg-surface-container rounded-xl px-4 py-3">
            Accès restreint — vous n&apos;avez pas la permission de voir le suivi de carrière.
          </p>
        )}

        {canView && (
          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex rounded-lg border border-outline-soft p-0.5 bg-surface-container-lowest">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => {
                    setLoading(true);
                    setType(t.value);
                  }}
                  className={`h-8 px-3 rounded-md text-label-md font-semibold transition-colors ${
                    type === t.value ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              value={annee}
              onChange={(e) => {
                setLoading(true);
                setAnnee(Number(e.target.value));
              }}
              className="h-9 px-2 rounded-lg border border-outline-soft bg-surface text-body-sm"
            >
              {[0, 1, 2, 3].map((d) => (
                <option key={d} value={anneeCourante - d}>
                  {anneeCourante - d}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        {canView && loading && <p className="text-body-sm text-on-surface-variant">Chargement…</p>}

        {canView && !loading && evenements.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-on-surface-variant gap-3">
            <TimelineOutlined style={{ fontSize: 44 }} className="text-outline-variant" />
            <p className="text-body-md text-center">Rien d&apos;enregistré sur cette période.</p>
          </div>
        )}

        {canView && !loading && evenements.length > 0 && (
          <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-x-auto">
            <table className="w-full text-body-sm">
              <thead className="bg-surface-row-alt text-on-surface-variant">
                <tr>
                  <th className="text-left font-semibold px-4 py-2.5">Date</th>
                  <th className="text-left font-semibold px-4 py-2.5">Agent</th>
                  <th className="text-left font-semibold px-4 py-2.5">Type</th>
                  <th className="text-left font-semibold px-4 py-2.5">Détail</th>
                </tr>
              </thead>
              <tbody>
                {evenements.map((ev) => (
                  <tr key={ev.id} className="border-t border-hairline">
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(ev.date_debut)}</td>
                    <td className="px-4 py-2.5">
                      <Link href={`/employees/${ev.employee_id}`} className="text-primary hover:underline">
                        {ev.employee_name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">{ev.type_libelle}</td>
                    <td className="px-4 py-2.5">
                      {ev.intitule}
                      <span className="text-outline">
                        {" "}
                        · {ev.categorie_libelle}
                        {ev.resultat_libelle ? ` · ${ev.resultat_libelle}` : ""}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
