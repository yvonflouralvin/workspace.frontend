"use client";

import { useEffect, useState } from "react";
import { RightDrawer } from "@repo/ui/RightDrawer";
import {
  ApiError,
  listFonctions,
  updateEmployee,
  type DossierIndividuel,
  type Employee,
  type Fonction,
} from "@/app/lib/api";

const INPUT = "w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

export const ETATS_CIVILS = ["Célibataire", "Marié(e)", "Divorcé(e)", "Veuf / veuve"];

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium text-on-surface">{label}</label>
      {children}
    </div>
  );
}

/** Le dossier individuel d'un agent : identité civile, embauche, contact
 *  d'urgence, fonction du référentiel. */
export function EmployeeDossierEditDrawer({
  employee,
  onClose,
  onSaved,
}: {
  employee: Employee;
  onClose: () => void;
  onSaved: (employee: Employee) => void;
}) {
  const [fonctions, setFonctions] = useState<Fonction[]>([]);
  const [d, setD] = useState<Required<DossierIndividuel>>({
    fonction_id: employee.fonction_id,
    matricule: employee.matricule,
    date_naissance: employee.date_naissance,
    lieu_naissance: employee.lieu_naissance,
    sexe: employee.sexe,
    nationalite: employee.nationalite,
    etat_civil: employee.etat_civil,
    numero_piece_identite: employee.numero_piece_identite,
    date_embauche: employee.date_embauche,
    contact_urgence_nom: employee.contact_urgence_nom,
    contact_urgence_telephone: employee.contact_urgence_telephone,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    listFonctions().then(setFonctions).catch(() => {});
  }, []);

  function champ<K extends keyof DossierIndividuel>(cle: K) {
    return {
      value: (d[cle] as string | number | null) ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setD((x) => ({ ...x, [cle]: e.target.value === "" ? null : e.target.value })),
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      onSaved(await updateEmployee(employee.id, { ...d, fonction_id: d.fonction_id ? Number(d.fonction_id) : null }));
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue");
    } finally {
      setSubmitting(false);
    }
  }

  // Une fonction archivée reste affichée si l'agent la porte encore.
  const fonctionActuelleArchivee =
    employee.fonction_id !== null && !fonctions.some((f) => f.id === employee.fonction_id);

  return (
    <RightDrawer title={`Dossier de ${employee.first_name} ${employee.last_name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}

        <p className="text-label-sm uppercase text-outline pt-1">Poste</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Matricule">
            <input {...champ("matricule")} className={INPUT} />
          </Champ>
          <Champ label="Date d'embauche">
            <input type="date" {...champ("date_embauche")} className={INPUT} />
          </Champ>
        </div>
        <Champ label="Fonction (référentiel)">
          <select {...champ("fonction_id")} className={INPUT}>
            <option value="">— Aucune —</option>
            {fonctionActuelleArchivee && (
              <option value={employee.fonction_id ?? ""}>{employee.fonction_name} (archivée)</option>
            )}
            {fonctions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Champ>

        <p className="text-label-sm uppercase text-outline pt-2">État civil</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Date de naissance">
            <input type="date" {...champ("date_naissance")} className={INPUT} />
          </Champ>
          <Champ label="Lieu de naissance">
            <input {...champ("lieu_naissance")} className={INPUT} />
          </Champ>
          <Champ label="Sexe">
            <select {...champ("sexe")} className={INPUT}>
              <option value="">—</option>
              <option value="F">Féminin</option>
              <option value="M">Masculin</option>
            </select>
          </Champ>
          <Champ label="État civil">
            <select {...champ("etat_civil")} className={INPUT}>
              <option value="">—</option>
              {ETATS_CIVILS.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Nationalité">
            <input {...champ("nationalite")} className={INPUT} />
          </Champ>
          <Champ label="N° de pièce d'identité">
            <input {...champ("numero_piece_identite")} className={INPUT} />
          </Champ>
        </div>

        <p className="text-label-sm uppercase text-outline pt-2">Contact d&apos;urgence</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Nom">
            <input {...champ("contact_urgence_nom")} className={INPUT} />
          </Champ>
          <Champ label="Téléphone">
            <input type="tel" {...champ("contact_urgence_telephone")} className={INPUT} />
          </Champ>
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
