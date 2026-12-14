"use client";

import { useEffect, useState } from "react";
import { AddOutlined, EventBusyOutlined } from "@mui/icons-material";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { RightDrawer } from "@repo/ui/RightDrawer";
import { Tabs } from "@repo/ui/Tabs";
import { useConfirmSuppression } from "@repo/ui/hooks/useConfirmSuppression";
import { DashboardShell } from "@/components/DashboardShell";
import {
  ApiError,
  annulerConge,
  deciderConge,
  demanderConge,
  enregistrerConge,
  listConges,
  listEmployees,
  listMesConges,
  listTypesConge,
  type Conge,
  type Employee,
  type Option,
  type StatutConge,
} from "@/app/lib/api";
import { formatDate, isoDuJour as aujourdhui } from "@/app/lib/dates";

const INPUT = "w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface";

const STATUT_CONGE: Record<StatutConge, { label: string; badge: string }> = {
  EN_ATTENTE: { label: "En attente", badge: "bg-tertiary/10 text-tertiary" },
  APPROUVE: { label: "Approuvé", badge: "bg-member-active-container text-member-active" },
  REFUSE: { label: "Refusé", badge: "bg-error-container/60 text-error" },
  ANNULE: { label: "Annulé", badge: "bg-surface-container text-on-surface-variant" },
};

function erreur(err: unknown): string {
  return err instanceof ApiError ? err.message : "Une erreur est survenue";
}

export default function CongesPage() {
  const { can } = usePermissions();
  const canView = can("hr.leaves.view");
  const canManage = can("hr.leaves.manage");

  const [types, setTypes] = useState<Option[]>([]);
  useEffect(() => {
    listTypesConge().then(setTypes).catch(() => {});
  }, []);

  const mesConges = <MesConges types={types} />;
  const tousLesConges = <TousLesConges types={types} canManage={canManage} />;

  return (
    <DashboardShell>
      <div className="p-4 md:p-8 max-w-[1152px] mx-auto space-y-5">
        <div>
          <h1 className="font-display text-headline-md text-on-surface">Congés et permissions</h1>
          <p className="text-body-md text-on-surface-variant mt-0.5 max-w-[66ch]">
            Les jours comptés sont les jours ouvrés, du lundi au vendredi. Les jours fériés ne sont pas
            encore retirés.
          </p>
        </div>
        {canView ? (
          <Tabs
            tabs={[
              { key: "equipe", label: "Toutes les demandes", content: tousLesConges },
              { key: "miens", label: "Mes congés", content: mesConges },
            ]}
          />
        ) : (
          mesConges
        )}
      </div>
    </DashboardShell>
  );
}

function LigneConge({ conge, actions, avecNom }: { conge: Conge; actions?: React.ReactNode; avecNom?: boolean }) {
  const s = STATUT_CONGE[conge.statut];
  return (
    <div className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-hairline last:border-b-0 flex-wrap">
      <div className="flex-1 min-w-[200px]">
        <p className="text-body-md font-medium text-on-surface">
          {avecNom ? `${conge.employee_name} · ` : ""}
          {conge.type_libelle}
        </p>
        <p className="text-label-md text-outline">
          Du {formatDate(conge.date_debut)} au {formatDate(conge.date_fin)} · {conge.jours_ouvres} jour
          {conge.jours_ouvres > 1 ? "s" : ""} ouvré{conge.jours_ouvres > 1 ? "s" : ""}
          {conge.motif ? ` · ${conge.motif}` : ""}
        </p>
        {conge.statut === "EN_ATTENTE" && conge.par_circuit && (
          <p className="text-label-md text-on-surface-variant mt-0.5">Suit le circuit d&apos;approbation.</p>
        )}
        {conge.commentaire_decision && (
          <p className="text-label-md text-on-surface-variant mt-0.5">« {conge.commentaire_decision} »</p>
        )}
      </div>
      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${s.badge}`}>{s.label}</span>
      {actions}
    </div>
  );
}

function annulable(c: Conge): boolean {
  return c.statut === "EN_ATTENTE" || (c.statut === "APPROUVE" && c.date_debut > aujourdhui());
}

function MesConges({ types }: { types: Option[] }) {
  const [conges, setConges] = useState<Conge[]>([]);
  const [loading, setLoading] = useState(true);
  const [sansDossier, setSansDossier] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const { confirmer, dialogue } = useConfirmSuppression();

  useEffect(() => {
    listMesConges()
      .then(setConges)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setSansDossier(true);
        else setError(erreur(err));
      })
      .finally(() => setLoading(false));
  }, []);

  function annuler(c: Conge) {
    confirmer({
      title: "Annuler cette demande ?",
      message: `${c.type_libelle}, du ${formatDate(c.date_debut)} au ${formatDate(c.date_fin)}.`,
      confirmLabel: "Annuler la demande",
      action: () =>
        annulerConge(c.id)
          .then((maj) => setConges((l) => l.map((x) => (x.id === maj.id ? maj : x))))
          .catch((err) => setError(erreur(err))),
    });
  }

  if (loading) return <p className="text-body-sm text-on-surface-variant">Chargement…</p>;
  if (sansDossier) {
    return (
      <p className="text-body-sm text-on-surface-variant bg-surface-container rounded-xl px-4 py-3">
        Aucun dossier d&apos;employé n&apos;est rattaché à votre compte : demandez aux RH de le lier pour
        pouvoir poser vos congés.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-lg bg-primary text-on-primary text-body-sm font-semibold shadow-button hover:bg-primary-container transition-colors"
        >
          <AddOutlined style={{ fontSize: 16 }} />
          Nouvelle demande
        </button>
      </div>
      {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
      {conges.length === 0 ? (
        <Vide texte="Vous n'avez posé aucun congé." />
      ) : (
        <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-hidden">
          {conges.map((c) => (
            <LigneConge
              key={c.id}
              conge={c}
              actions={
                annulable(c) ? (
                  <button onClick={() => annuler(c)} className="text-label-md font-semibold text-on-surface-variant hover:text-error">
                    Annuler
                  </button>
                ) : null
              }
            />
          ))}
        </div>
      )}
      {showForm && (
        <CongeDrawer
          titre="Demander un congé"
          types={types}
          onClose={() => setShowForm(false)}
          envoyer={(data) => demanderConge(data)}
          onSaved={(c) => setConges((l) => [c, ...l])}
        />
      )}
      {dialogue}
    </div>
  );
}

function TousLesConges({ types, canManage }: { types: Option[]; canManage: boolean }) {
  const [statut, setStatut] = useState<StatutConge | "">("EN_ATTENTE");
  const [conges, setConges] = useState<Conge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [refus, setRefus] = useState<Conge | null>(null);

  useEffect(() => {
    setLoading(true);
    listConges(statut ? { statut } : {})
      .then(setConges)
      .catch((err) => setError(erreur(err)))
      .finally(() => setLoading(false));
  }, [statut]);

  function remplacer(maj: Conge) {
    setConges((l) => (statut && maj.statut !== statut ? l.filter((x) => x.id !== maj.id) : l.map((x) => (x.id === maj.id ? maj : x))));
  }

  async function approuver(c: Conge) {
    setError(null);
    try {
      remplacer(await deciderConge(c.id, "approve"));
    } catch (err) {
      setError(erreur(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <select value={statut} onChange={(e) => setStatut(e.target.value as StatutConge | "")} className={`${INPUT} w-auto`}>
          <option value="">Tous les statuts</option>
          {(Object.keys(STATUT_CONGE) as StatutConge[]).map((s) => (
            <option key={s} value={s}>
              {STATUT_CONGE[s].label}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        {canManage && (
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-lg bg-primary text-on-primary text-body-sm font-semibold shadow-button hover:bg-primary-container transition-colors"
          >
            <AddOutlined style={{ fontSize: 16 }} />
            Enregistrer un congé
          </button>
        )}
      </div>
      {error && <p className="text-body-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
      {loading ? (
        <p className="text-body-sm text-on-surface-variant">Chargement…</p>
      ) : conges.length === 0 ? (
        <Vide texte={statut === "EN_ATTENTE" ? "Aucune demande en attente." : "Aucun congé."} />
      ) : (
        <div className="rounded-2xl border border-outline-soft bg-surface-container-lowest overflow-hidden">
          {conges.map((c) => (
            <LigneConge
              key={c.id}
              conge={c}
              avecNom
              actions={
                canManage && c.statut === "EN_ATTENTE" && !c.par_circuit ? (
                  <span className="flex gap-2">
                    <button onClick={() => setRefus(c)} className="h-8 px-3 rounded-lg border border-outline-soft text-label-md font-semibold text-on-surface-variant hover:bg-surface-container">
                      Refuser
                    </button>
                    <button onClick={() => approuver(c)} className="h-8 px-3 rounded-lg bg-secondary text-on-primary text-label-md font-semibold">
                      Approuver
                    </button>
                  </span>
                ) : null
              }
            />
          ))}
        </div>
      )}
      {showForm && (
        <CongeDrawer
          titre="Enregistrer un congé accordé"
          aide="Un congé enregistré par la RH est approuvé d'emblée : c'est la consignation d'un congé déjà accordé."
          types={types}
          avecAgent
          onClose={() => setShowForm(false)}
          envoyer={(data) => enregistrerConge(data as Parameters<typeof enregistrerConge>[0])}
          onSaved={(c) => {
            if (!statut || c.statut === statut) setConges((l) => [c, ...l]);
          }}
        />
      )}
      {refus && <RefusDrawer conge={refus} onClose={() => setRefus(null)} onSaved={remplacer} />}
    </div>
  );
}

function Vide({ texte }: { texte: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-on-surface-variant gap-3">
      <EventBusyOutlined style={{ fontSize: 40 }} className="text-outline-variant" />
      <p className="text-body-md">{texte}</p>
    </div>
  );
}

function CongeDrawer({
  titre,
  aide,
  types,
  avecAgent,
  onClose,
  envoyer,
  onSaved,
}: {
  titre: string;
  aide?: string;
  types: Option[];
  avecAgent?: boolean;
  onClose: () => void;
  envoyer: (data: { type_conge: string; date_debut: string; date_fin: string; motif: string | null; employee_id?: number }) => Promise<Conge>;
  onSaved: (c: Conge) => void;
}) {
  const [agents, setAgents] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [type, setType] = useState("CONGE_ANNUEL");
  const [debut, setDebut] = useState(aujourdhui());
  const [fin, setFin] = useState(aujourdhui());
  const [motif, setMotif] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (avecAgent) listEmployees().then(setAgents).catch(() => {});
  }, [avecAgent]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (avecAgent && !employeeId) return;
    setError(null);
    setSubmitting(true);
    try {
      onSaved(
        await envoyer({
          type_conge: type,
          date_debut: debut,
          date_fin: fin,
          motif: motif || null,
          ...(avecAgent && employeeId ? { employee_id: employeeId } : {}),
        })
      );
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={titre} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {aide && <p className="text-body-sm text-on-surface-variant">{aide}</p>}
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        {avecAgent && (
          <div className="space-y-1">
            <label className="text-sm font-medium text-on-surface">Agent</label>
            <select required value={employeeId ?? ""} onChange={(e) => setEmployeeId(Number(e.target.value) || null)} className={INPUT}>
              <option value="">Choisir un agent…</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.last_name} {a.first_name}
                  {a.matricule ? ` — ${a.matricule}` : ""}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-sm font-medium text-on-surface">Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className={INPUT}>
            {types.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-sm font-medium text-on-surface">Du</label>
            <input
              type="date"
              required
              value={debut}
              onChange={(e) => {
                setDebut(e.target.value);
                if (fin < e.target.value) setFin(e.target.value);
              }}
              className={INPUT}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-on-surface">Au</label>
            <input type="date" required min={debut} value={fin} onChange={(e) => setFin(e.target.value)} className={INPUT} />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium text-on-surface">Motif</label>
          <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} className={INPUT} />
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

function RefusDrawer({ conge, onClose, onSaved }: { conge: Conge; onClose: () => void; onSaved: (c: Conge) => void }) {
  const [commentaire, setCommentaire] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      onSaved(await deciderConge(conge.id, "reject", commentaire || null));
      onClose();
    } catch (err) {
      setError(erreur(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RightDrawer title={`Refuser la demande de ${conge.employee_name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-error bg-error-container/40 rounded-lg px-3 py-2">{error}</p>}
        <p className="text-body-sm text-on-surface-variant">
          {conge.type_libelle}, du {formatDate(conge.date_debut)} au {formatDate(conge.date_fin)}.
        </p>
        <div className="space-y-1">
          <label className="text-sm font-medium text-on-surface">Motif du refus</label>
          <textarea value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={3} className={INPUT} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors">
            Annuler
          </button>
          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl text-sm font-medium bg-error text-on-primary disabled:opacity-50">
            {submitting ? "Envoi…" : "Refuser"}
          </button>
        </div>
      </form>
    </RightDrawer>
  );
}
