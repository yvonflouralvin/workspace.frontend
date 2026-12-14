"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeftOutlined, ChevronRightOutlined } from "@mui/icons-material";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { SearchField } from "@repo/ui/SearchField";
import { Tabs } from "@repo/ui/Tabs";
import { DashboardShell } from "@/components/DashboardShell";
import {
  ApiError,
  enregistrerReleve,
  getReleve,
  getSynthesePresences,
  type LignePresence,
  type StatutPresence,
  type Synthese,
} from "@/app/lib/api";
import { formatDate, isoDuJour } from "@/app/lib/dates";

const INPUT = "px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

const STATUTS: Record<StatutPresence, { label: string; actif: string }> = {
  PRESENT: { label: "Présent", actif: "bg-member-active-container text-member-active border-transparent" },
  RETARD: { label: "Retard", actif: "bg-tertiary/15 text-tertiary border-transparent" },
  ABSENT: { label: "Absent", actif: "bg-error-container/70 text-error border-transparent" },
  ABSENCE_JUSTIFIEE: { label: "Justifiée", actif: "bg-primary/10 text-primary border-transparent" },
};

function erreur(err: unknown): string {
  return err instanceof ApiError ? err.message : "Une erreur est survenue";
}

function decaler(jour: string, jours: number): string {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(a, m - 1, j + jours);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function PresencesPage() {
  const { can } = usePermissions();
  const canView = can("hr.attendance.view");
  const canManage = can("hr.attendance.manage");

  return (
    <DashboardShell>
      <div className="p-4 md:p-8 max-w-[1152px] mx-auto space-y-5">
        <div>
          <h1 className="font-display text-headline-md text-on-surface">Présences et absences</h1>
          <p className="text-body-md text-on-surface-variant mt-0.5 max-w-[66ch]">
            Le relevé d&apos;une journée, saisi par un responsable. Un agent en congé approuvé est signalé
            sans qu&apos;il faille le relever.
          </p>
        </div>
        {canView ? (
          <Tabs
            tabs={[
              { key: "jour", label: "Relevé du jour", content: <ReleveJour canManage={canManage} /> },
              { key: "synthese", label: "Synthèse", content: <SyntheseVue /> },
            ]}
          />
        ) : (
          <p className="text-body-sm text-on-surface-variant bg-surface-container rounded-xl px-4 py-3">
            Accès restreint — vous n&apos;avez pas la permission de voir les présences.
          </p>
        )}
      </div>
    </DashboardShell>
  );
}

type Saisie = { statut: StatutPresence | null; heure_arrivee: string | null; commentaire: string | null };

function ReleveJour({ canManage }: { canManage: boolean }) {
  const [jour, setJour] = useState(isoDuJour());
  const [lignes, setLignes] = useState<LignePresence[]>([]);
  const [saisies, setSaisies] = useState<Record<number, Saisie>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const futur = jour > isoDuJour();

  useEffect(() => {
    setLoading(true);
    setError(null);
    setMessage(null);
    getReleve(jour)
      .then((r) => {
        setLignes(r.lignes);
        setSaisies({});
      })
      .catch((err) => setError(erreur(err)))
      .finally(() => setLoading(false));
  }, [jour]);

  const valeur = (l: LignePresence): Saisie =>
    saisies[l.employee_id] ?? { statut: l.statut, heure_arrivee: l.heure_arrivee, commentaire: l.commentaire };

  function modifier(l: LignePresence, patch: Partial<Saisie>) {
    setMessage(null);
    setSaisies((s) => ({ ...s, [l.employee_id]: { ...valeur(l), ...patch } }));
  }

  function toutPresent() {
    const suite: Record<number, Saisie> = { ...saisies };
    for (const l of lignes) {
      if (!l.conge && valeur(l).statut === null) suite[l.employee_id] = { statut: "PRESENT", heure_arrivee: null, commentaire: null };
    }
    setSaisies(suite);
  }

  async function enregistrer() {
    setSaving(true);
    setError(null);
    try {
      const envoi = Object.entries(saisies).map(([id, s]) => ({
        employee_id: Number(id),
        statut: s.statut,
        heure_arrivee: s.statut === "RETARD" ? s.heure_arrivee : null,
        commentaire: s.commentaire,
      }));
      const r = await enregistrerReleve(jour, envoi);
      setLignes(r.lignes);
      setSaisies({});
      setMessage(`Relevé du ${formatDate(jour)} enregistré.`);
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSaving(false);
    }
  }

  const filtrees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lignes;
    return lignes.filter((l) => [l.employee_name, l.matricule ?? "", l.group_name].some((v) => v.toLowerCase().includes(q)));
  }, [lignes, search]);

  const nonReleves = lignes.filter((l) => !l.conge && valeur(l).statut === null).length;
  const modifs = Object.keys(saisies).length;
  const editable = canManage && !futur;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={() => setJour(decaler(jour, -1))} title="Jour précédent" className="w-9 h-9 flex items-center justify-center rounded-lg border border-outline-soft hover:bg-surface-container">
          <ChevronLeftOutlined style={{ fontSize: 18 }} />
        </button>
        <input type="date" value={jour} max={isoDuJour()} onChange={(e) => e.target.value && setJour(e.target.value)} className={INPUT} />
        <button
          onClick={() => setJour(decaler(jour, 1))}
          disabled={jour >= isoDuJour()}
          title="Jour suivant"
          className="w-9 h-9 flex items-center justify-center rounded-lg border border-outline-soft hover:bg-surface-container disabled:opacity-40"
        >
          <ChevronRightOutlined style={{ fontSize: 18 }} />
        </button>
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un agent…" className="w-full md:w-[240px]" />
        <span className="flex-1" />
        {editable && (
          <>
            <button onClick={toutPresent} disabled={nonReleves === 0} className="h-[38px] px-3 rounded-lg border border-outline-soft text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-40">
              Marquer les non-relevés présents
            </button>
            <button
              onClick={enregistrer}
              disabled={saving || modifs === 0}
              className="h-[38px] px-4 rounded-lg bg-primary text-on-primary text-body-sm font-semibold shadow-button hover:bg-primary-container disabled:opacity-50"
            >
              {saving ? "Enregistrement…" : modifs > 0 ? `Enregistrer (${modifs})` : "Enregistrer"}
            </button>
          </>
        )}
      </div>

      {!loading && (
        <p className="text-label-md text-outline">
          {lignes.length} agent{lignes.length > 1 ? "s" : ""} · {nonReleves} non relevé{nonReleves > 1 ? "s" : ""}
        </p>
      )}
      {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
      {message && <p className="text-body-sm text-member-active bg-member-active-container rounded-lg px-3 py-2">{message}</p>}

      {loading ? (
        <p className="text-body-sm text-on-surface-variant">Chargement…</p>
      ) : filtrees.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant py-8 text-center">Aucun agent.</p>
      ) : (
        <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-hidden">
          {filtrees.map((l) => {
            const v = valeur(l);
            return (
              <div key={l.employee_id} className="flex items-center gap-3 px-4 md:px-5 py-2.5 border-b border-hairline last:border-b-0 flex-wrap">
                <div className="flex-1 min-w-[180px]">
                  <p className="text-body-md font-medium text-on-surface truncate">
                    {l.employee_name}
                    {saisies[l.employee_id] && <span className="ml-1.5 text-primary" title="Modifié, non enregistré">•</span>}
                  </p>
                  <p className="text-label-md text-outline truncate">{[l.matricule, l.group_name].filter(Boolean).join(" · ")}</p>
                </div>
                {l.conge ? (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">En congé — {l.conge}</span>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(Object.keys(STATUTS) as StatutPresence[]).map((s) => (
                      <button
                        key={s}
                        disabled={!editable}
                        onClick={() => modifier(l, { statut: v.statut === s ? null : s })}
                        className={`h-8 px-2.5 rounded-lg border text-label-md font-semibold transition-colors disabled:cursor-default ${
                          v.statut === s ? STATUTS[s].actif : "border-outline-soft text-on-surface-variant hover:bg-surface-container"
                        } ${!editable && v.statut !== s ? "opacity-40" : ""}`}
                      >
                        {STATUTS[s].label}
                      </button>
                    ))}
                    {v.statut === "RETARD" && (
                      <input
                        type="time"
                        disabled={!editable}
                        value={v.heure_arrivee?.slice(0, 5) ?? ""}
                        onChange={(e) => modifier(l, { heure_arrivee: e.target.value || null })}
                        className={`${INPUT} h-8 py-0`}
                        title="Heure d'arrivée"
                      />
                    )}
                    {v.statut && v.statut !== "PRESENT" && (
                      <input
                        disabled={!editable}
                        value={v.commentaire ?? ""}
                        onChange={(e) => modifier(l, { commentaire: e.target.value || null })}
                        placeholder="Commentaire"
                        className={`${INPUT} h-8 py-0 w-[160px]`}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SyntheseVue() {
  const [debut, setDebut] = useState(() => isoDuJour().slice(0, 8) + "01");
  const [fin, setFin] = useState(isoDuJour());
  const [synthese, setSynthese] = useState<Synthese | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fin < debut) return;
    setLoading(true);
    setError(null);
    getSynthesePresences(debut, fin)
      .then(setSynthese)
      .catch((err) => setError(erreur(err)))
      .finally(() => setLoading(false));
  }, [debut, fin]);

  const colonnes: { cle: keyof Synthese["lignes"][number]; label: string }[] = [
    { cle: "present", label: "Présent" },
    { cle: "retard", label: "Retard" },
    { cle: "absent", label: "Absent" },
    { cle: "absence_justifiee", label: "Justifiée" },
    { cle: "jours_conge", label: "Congé" },
    { cle: "non_releves", label: "Non relevé" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <label className="text-body-sm text-on-surface-variant">Du</label>
        <input type="date" value={debut} onChange={(e) => e.target.value && setDebut(e.target.value)} className={INPUT} />
        <label className="text-body-sm text-on-surface-variant">au</label>
        <input type="date" value={fin} min={debut} onChange={(e) => e.target.value && setFin(e.target.value)} className={INPUT} />
        {synthese && <span className="text-label-md text-outline">{synthese.jours_ouvres} jours ouvrés</span>}
      </div>
      {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
      {loading || !synthese ? (
        <p className="text-body-sm text-on-surface-variant">Chargement…</p>
      ) : synthese.lignes.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant py-8 text-center">Aucun agent.</p>
      ) : (
        <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-x-auto">
          <table className="w-full text-body-sm">
            <thead>
              <tr className="bg-surface-row-alt text-label-sm uppercase text-outline">
                <th className="text-left font-normal px-4 py-2.5">Agent</th>
                {colonnes.map((c) => (
                  <th key={c.cle} className="text-right font-normal px-3 py-2.5 whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {synthese.lignes.map((l) => (
                <tr key={l.employee_id} className="border-t border-hairline">
                  <td className="px-4 py-2.5 text-on-surface whitespace-nowrap">{l.employee_name}</td>
                  {colonnes.map((c) => (
                    <td
                      key={c.cle}
                      className={`px-3 py-2.5 text-right tabular-nums ${
                        c.cle === "non_releves" && l.non_releves > 0 ? "text-error font-semibold" : "text-on-surface-variant"
                      }`}
                    >
                      {l[c.cle]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
