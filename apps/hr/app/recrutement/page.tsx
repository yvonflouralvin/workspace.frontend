"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AddOutlined, EditOutlined, PersonAddOutlined, WorkOutlineOutlined } from "@mui/icons-material";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { RightDrawer } from "@repo/ui/RightDrawer";
import { DashboardShell } from "@/components/DashboardShell";
import {
  ApiError,
  createCandidature,
  createPoste,
  embaucherCandidature,
  listCandidatures,
  listFonctions,
  listGroupOptions,
  listPostes,
  updateCandidature,
  updatePoste,
  type Candidature,
  type CandidatureInput,
  type EtapeCandidature,
  type Fonction,
  type GroupOption,
  type Poste,
  type PosteInput,
  type StatutPoste,
} from "@/app/lib/api";
import { formatDate, isoDuJour } from "@/app/lib/dates";

const INPUT = "w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

const ETAPES: { value: EtapeCandidature; label: string }[] = [
  { value: "RECUE", label: "Reçue" },
  { value: "PRESELECTIONNEE", label: "Présélectionnée" },
  { value: "ENTRETIEN", label: "Entretien" },
  { value: "RETENUE", label: "Retenue" },
  { value: "EMBAUCHEE", label: "Embauchée" },
  { value: "REFUSEE", label: "Refusée" },
];

const STATUTS: Record<StatutPoste, { label: string; teinte: string }> = {
  OUVERT: { label: "Ouvert", teinte: "bg-member-active-container text-member-active" },
  POURVU: { label: "Pourvu", teinte: "bg-primary/10 text-primary" },
  FERME: { label: "Fermé", teinte: "bg-surface-container text-on-surface-variant" },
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

function Pied({ onClose, submitting, label }: { onClose: () => void; submitting: boolean; label: string }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors">
        Annuler
      </button>
      <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl text-sm font-medium bg-primary text-on-primary disabled:opacity-50">
        {submitting ? "Enregistrement…" : label}
      </button>
    </div>
  );
}

export default function RecrutementPage() {
  const { can } = usePermissions();
  const canView = can("hr.recruitment.view");
  const canManage = can("hr.recruitment.manage");
  const canHire = canManage && can("hr.employees.manage");

  const [postes, setPostes] = useState<Poste[]>([]);
  const [filtre, setFiltre] = useState<StatutPoste | "TOUS">("OUVERT");
  const [selection, setSelection] = useState<number | null>(null);
  const [candidatures, setCandidatures] = useState<Candidature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fonctions, setFonctions] = useState<Fonction[]>([]);
  const [groupes, setGroupes] = useState<GroupOption[]>([]);
  const [posteForm, setPosteForm] = useState<{ poste: Poste | null } | null>(null);
  const [showCandidature, setShowCandidature] = useState(false);
  const [aEmbaucher, setAEmbaucher] = useState<Candidature | null>(null);

  useEffect(() => {
    if (!canView) return;
    listPostes()
      .then(setPostes)
      .catch((err) => setError(erreur(err)))
      .finally(() => setLoading(false));
    listFonctions().then(setFonctions).catch(() => {});
    listGroupOptions().then(setGroupes).catch(() => {});
  }, [canView]);

  useEffect(() => {
    if (selection === null) return;
    listCandidatures(selection)
      .then(setCandidatures)
      .catch((err) => setError(erreur(err)));
  }, [selection]);

  const visibles = useMemo(
    () => (filtre === "TOUS" ? postes : postes.filter((p) => p.statut === filtre)),
    [postes, filtre]
  );
  const poste = postes.find((p) => p.id === selection) ?? null;

  function majPoste(p: Poste) {
    setPostes((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [p, ...l]));
  }

  function rafraichirPoste(id: number) {
    listPostes().then(setPostes).catch(() => {});
    listCandidatures(id).then(setCandidatures).catch(() => {});
  }

  async function changerEtape(c: Candidature, etape: EtapeCandidature) {
    setError(null);
    try {
      const maj = await updateCandidature(c.id, { etape });
      setCandidatures((l) => l.map((x) => (x.id === maj.id ? maj : x)));
      if (poste) rafraichirPoste(poste.id);
    } catch (err) {
      setError(erreur(err));
    }
  }

  async function changerStatut(p: Poste, statut: StatutPoste) {
    setError(null);
    try {
      majPoste(await updatePoste(p.id, { statut }));
    } catch (err) {
      setError(erreur(err));
    }
  }

  return (
    <DashboardShell>
      <div className="p-4 md:p-8 max-w-[1200px] mx-auto space-y-5">
        <div className="flex items-start gap-4 flex-wrap">
          <div className="flex-1 min-w-[220px]">
            <h1 className="font-display text-headline-md text-on-surface">Recrutement</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5 max-w-[62ch]">
              Les postes ouverts et leurs candidatures. Une candidature n&apos;entre dans le personnel
              qu&apos;à l&apos;embauche, qui crée le dossier de l&apos;agent.
            </p>
          </div>
          {canManage && (
            <button
              onClick={() => setPosteForm({ poste: null })}
              className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-lg bg-primary text-on-primary text-body-sm font-semibold shadow-button hover:bg-primary-container transition-colors"
            >
              <AddOutlined style={{ fontSize: 16 }} />
              Nouveau poste
            </button>
          )}
        </div>

        {!canView && (
          <p className="text-body-sm text-on-surface-variant bg-surface-container rounded-xl px-4 py-3">
            Accès restreint — vous n&apos;avez pas la permission de voir le recrutement.
          </p>
        )}

        {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}

        {canView && (
          <div className="inline-flex rounded-lg border border-outline-soft p-0.5 bg-surface-container-lowest">
            {(["OUVERT", "POURVU", "FERME", "TOUS"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setFiltre(v)}
                className={`h-8 px-3 rounded-md text-label-md font-semibold transition-colors ${
                  filtre === v ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                {v === "TOUS" ? "Tous" : STATUTS[v].label + "s"}
              </button>
            ))}
          </div>
        )}

        {canView && loading && <p className="text-body-sm text-on-surface-variant">Chargement…</p>}

        {canView && !loading && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-5">
            <div className="flex flex-col gap-2.5">
              {visibles.length === 0 && (
                <div className="flex flex-col items-center justify-center py-14 text-on-surface-variant gap-3">
                  <WorkOutlineOutlined style={{ fontSize: 44 }} className="text-outline-variant" />
                  <p className="text-body-md text-center">Aucun poste dans cette liste.</p>
                </div>
              )}
              {visibles.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    if (p.id !== selection) setCandidatures([]);
                    setSelection(p.id);
                  }}
                  className={`text-left rounded-2xl border p-4 transition-colors ${
                    selection === p.id
                      ? "border-primary bg-primary/5"
                      : "border-outline-soft bg-surface-container-lowest hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-body-md font-semibold text-on-surface break-words">{p.intitule}</p>
                    <span className={`rounded-full px-2.5 py-0.5 text-label-sm font-semibold ${STATUTS[p.statut].teinte}`}>
                      {STATUTS[p.statut].label}
                    </span>
                  </div>
                  <p className="text-label-md text-outline mt-1">
                    {[p.group_name, p.fonction_name].filter(Boolean).join(" · ") || "—"} · ouvert le{" "}
                    {formatDate(p.date_ouverture)}
                    {p.date_limite ? ` · jusqu'au ${formatDate(p.date_limite)}` : ""}
                  </p>
                  <p className="text-body-sm text-on-surface-variant mt-2">
                    {p.candidatures} candidature{p.candidatures > 1 ? "s" : ""} · {p.par_etape.ENTRETIEN ?? 0} en
                    entretien · {p.par_etape.EMBAUCHEE ?? 0}/{p.nombre_postes} pourvu{p.nombre_postes > 1 ? "s" : ""}
                  </p>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest p-4 min-h-[240px]">
              {!poste && (
                <p className="text-body-sm text-on-surface-variant">Choisissez un poste pour voir ses candidatures.</p>
              )}
              {poste && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <h2 className="font-display text-headline-sm text-on-surface break-words">{poste.intitule}</h2>
                      {poste.description && (
                        <p className="text-body-sm text-on-surface-variant mt-1 whitespace-pre-line">{poste.description}</p>
                      )}
                    </div>
                    {canManage && (
                      <div className="flex gap-2">
                        <select
                          value={poste.statut}
                          onChange={(e) => changerStatut(poste, e.target.value as StatutPoste)}
                          className="h-9 px-2 rounded-lg border border-outline-soft bg-surface text-body-sm"
                        >
                          {(Object.keys(STATUTS) as StatutPoste[]).map((s) => (
                            <option key={s} value={s}>
                              {STATUTS[s].label}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => setPosteForm({ poste })}
                          title="Modifier le poste"
                          className="w-9 h-9 flex items-center justify-center rounded-lg border border-outline-soft text-on-surface-variant hover:bg-surface-container"
                        >
                          <EditOutlined style={{ fontSize: 16 }} />
                        </button>
                        {poste.statut === "OUVERT" && (
                          <button
                            onClick={() => setShowCandidature(true)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-on-primary text-body-sm font-semibold"
                          >
                            <AddOutlined style={{ fontSize: 16 }} />
                            Candidature
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {candidatures.length === 0 && (
                    <p className="text-body-sm text-on-surface-variant">Aucune candidature pour ce poste.</p>
                  )}

                  {candidatures.length > 0 && (
                    <ul className="flex flex-col divide-y divide-hairline">
                      {candidatures.map((c) => (
                        <li key={c.id} className="py-3 flex items-start gap-3 flex-wrap">
                          <div className="flex-1 min-w-[180px]">
                            <p className="text-body-sm font-semibold text-on-surface">
                              {c.prenom} {c.nom}
                            </p>
                            <p className="text-label-md text-outline">
                              {[c.email, c.telephone].filter(Boolean).join(" · ") || "Sans coordonnées"} · reçue le{" "}
                              {formatDate(c.date_reception)}
                            </p>
                            {c.notes && <p className="text-body-sm text-on-surface-variant mt-1 whitespace-pre-line">{c.notes}</p>}
                          </div>
                          {c.etape === "EMBAUCHEE" ? (
                            c.employee_id ? (
                              <Link href={`/employees/${c.employee_id}`} className="text-body-sm font-semibold text-primary hover:underline">
                                Embauchée — voir le dossier
                              </Link>
                            ) : (
                              <span className="text-body-sm text-on-surface-variant">Embauchée</span>
                            )
                          ) : (
                            <div className="flex items-center gap-2">
                              <select
                                value={c.etape}
                                disabled={!canManage}
                                onChange={(e) => changerEtape(c, e.target.value as EtapeCandidature)}
                                className="h-8 px-2 rounded-lg border border-outline-soft bg-surface text-body-sm"
                              >
                                {ETAPES.filter((e) => e.value !== "EMBAUCHEE").map((e) => (
                                  <option key={e.value} value={e.value}>
                                    {e.label}
                                  </option>
                                ))}
                              </select>
                              {canHire && c.etape !== "REFUSEE" && (
                                <button
                                  onClick={() => setAEmbaucher(c)}
                                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-outline-soft text-body-sm font-semibold text-primary hover:bg-primary/5"
                                >
                                  <PersonAddOutlined style={{ fontSize: 16 }} />
                                  Embaucher
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {posteForm && (
        <PosteDrawer
          poste={posteForm.poste}
          fonctions={fonctions}
          groupes={groupes}
          onClose={() => setPosteForm(null)}
          onSaved={(p) => {
            majPoste(p);
            setSelection(p.id);
          }}
        />
      )}
      {showCandidature && poste && (
        <CandidatureDrawer
          posteId={poste.id}
          onClose={() => setShowCandidature(false)}
          onSaved={() => rafraichirPoste(poste.id)}
        />
      )}
      {aEmbaucher && poste && (
        <EmbaucheDrawer
          candidature={aEmbaucher}
          poste={poste}
          groupes={groupes}
          onClose={() => setAEmbaucher(null)}
          onSaved={() => rafraichirPoste(poste.id)}
        />
      )}
    </DashboardShell>
  );
}

function PosteDrawer({
  poste,
  fonctions,
  groupes,
  onClose,
  onSaved,
}: {
  poste: Poste | null;
  fonctions: Fonction[];
  groupes: GroupOption[];
  onClose: () => void;
  onSaved: (p: Poste) => void;
}) {
  const [f, setF] = useState<PosteInput>({
    intitule: poste?.intitule ?? "",
    fonction_id: poste?.fonction_id ?? null,
    group_id: poste?.group_id ?? null,
    nombre_postes: poste?.nombre_postes ?? 1,
    description: poste?.description ?? null,
    date_limite: poste?.date_limite ?? null,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const corps = { ...f, date_limite: f.date_limite || null, description: f.description || null };
      onSaved(poste ? await updatePoste(poste.id, corps) : await createPoste(corps));
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={poste ? "Modifier le poste" : "Nouveau poste"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <Champ label="Intitulé du poste">
          <input required value={f.intitule} onChange={(e) => setF({ ...f, intitule: e.target.value })} className={INPUT} />
        </Champ>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Fonction (référentiel)">
            <select
              value={f.fonction_id ?? ""}
              onChange={(e) => setF({ ...f, fonction_id: e.target.value ? Number(e.target.value) : null })}
              className={INPUT}
            >
              <option value="">— Aucune —</option>
              {fonctions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Équipe d'arrivée">
            <select
              value={f.group_id ?? ""}
              onChange={(e) => setF({ ...f, group_id: e.target.value ? Number(e.target.value) : null })}
              className={INPUT}
            >
              <option value="">— À choisir à l&apos;embauche —</option>
              {groupes.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.path}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Nombre de postes">
            <input
              type="number"
              min={1}
              value={f.nombre_postes ?? 1}
              onChange={(e) => setF({ ...f, nombre_postes: Number(e.target.value) || 1 })}
              className={INPUT}
            />
          </Champ>
          <Champ label="Date limite de candidature">
            <input type="date" value={f.date_limite ?? ""} onChange={(e) => setF({ ...f, date_limite: e.target.value })} className={INPUT} />
          </Champ>
        </div>
        <Champ label="Description">
          <textarea rows={5} value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value })} className={INPUT} />
        </Champ>
        <Pied onClose={onClose} submitting={submitting} label="Enregistrer" />
      </form>
    </RightDrawer>
  );
}

function CandidatureDrawer({
  posteId,
  onClose,
  onSaved,
}: {
  posteId: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<CandidatureInput>({ prenom: "", nom: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createCandidature(posteId, {
        ...f,
        email: f.email || null,
        telephone: f.telephone || null,
        notes: f.notes || null,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title="Nouvelle candidature" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Prénom">
            <input required value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} className={INPUT} />
          </Champ>
          <Champ label="Nom">
            <input required value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} className={INPUT} />
          </Champ>
          <Champ label="E-mail">
            <input type="email" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value })} className={INPUT} />
          </Champ>
          <Champ label="Téléphone">
            <input type="tel" value={f.telephone ?? ""} onChange={(e) => setF({ ...f, telephone: e.target.value })} className={INPUT} />
          </Champ>
        </div>
        <Champ label="Notes">
          <textarea rows={4} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} className={INPUT} />
        </Champ>
        <Pied onClose={onClose} submitting={submitting} label="Enregistrer" />
      </form>
    </RightDrawer>
  );
}

function EmbaucheDrawer({
  candidature,
  poste,
  groupes,
  onClose,
  onSaved,
}: {
  candidature: Candidature;
  poste: Poste;
  groupes: GroupOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [email, setEmail] = useState(candidature.email ?? "");
  const [groupId, setGroupId] = useState<number | null>(poste.group_id);
  const [matricule, setMatricule] = useState("");
  const [dateEmbauche, setDateEmbauche] = useState(isoDuJour());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await embaucherCandidature(candidature.id, {
        email: email || null,
        group_id: groupId,
        matricule: matricule || null,
        date_embauche: dateEmbauche || null,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={`Embaucher ${candidature.prenom} ${candidature.nom}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <p className="text-body-sm text-on-surface-variant">
          Le dossier de l&apos;agent est créé avec le poste « {poste.intitule} »
          {poste.fonction_name ? ` et la fonction ${poste.fonction_name}` : ""}. Le reste du dossier se complète
          ensuite depuis sa fiche.
        </p>
        <Champ label="E-mail">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
        </Champ>
        <Champ label="Équipe de rattachement">
          <select
            required
            value={groupId ?? ""}
            onChange={(e) => setGroupId(e.target.value ? Number(e.target.value) : null)}
            className={INPUT}
          >
            <option value="">— Choisir —</option>
            {groupes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.path}
              </option>
            ))}
          </select>
        </Champ>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Champ label="Matricule">
            <input value={matricule} onChange={(e) => setMatricule(e.target.value)} className={INPUT} />
          </Champ>
          <Champ label="Date d'embauche">
            <input type="date" value={dateEmbauche} onChange={(e) => setDateEmbauche(e.target.value)} className={INPUT} />
          </Champ>
        </div>
        <Pied onClose={onClose} submitting={submitting} label="Embaucher" />
      </form>
    </RightDrawer>
  );
}
