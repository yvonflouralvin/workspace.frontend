import { apiFetch } from "@repo/network/client";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseResponse(response: Response) {
  const data = await response.json();

  if (!response.ok) {
    // FastAPI répond `detail` : sans cette lecture, « Le matricule BF-001 est
    // déjà attribué » arrivait à l'écran sous la forme « Une erreur est survenue ».
    const detail = typeof data.detail === "string" ? data.detail : null;
    throw new ApiError(data.message ?? detail ?? "Une erreur est survenue", response.status);
  }

  return data;
}

export async function listDepartments(): Promise<{
  departments: { id: number; name: string; headcount: number; manager_id: number | null }[];
}> {
  const response = await apiFetch("/api/departments");

  return parseResponse(response);
}

export async function logout() {
  const response = await apiFetch("/api/logout", { method: "POST" });

  return parseResponse(response);
}

export interface GroupSummary {
  id: number;
  name: string;
  is_root: boolean;
  subgroup_count: number;
  employee_count: number;
}

export interface EmployeeSummary {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

export interface GroupDetail {
  id: number;
  name: string;
  parent_id: number | null;
  is_root: boolean;
  manager: EmployeeSummary | null;
  ancestors: GroupSummary[];
  children: GroupSummary[];
  employees: EmployeeSummary[];
}

export interface GroupOption {
  id: number;
  path: string;
}

export interface Employee {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  group_id: number;
  group_name: string;
  job_title: string | null;
  fonction_id: number | null;
  fonction_name: string | null;
  address: string | null;
  phone: string | null;
  matricule: string | null;
  date_naissance: string | null;
  lieu_naissance: string | null;
  sexe: "F" | "M" | null;
  nationalite: string | null;
  etat_civil: string | null;
  numero_piece_identite: string | null;
  date_embauche: string | null;
  contact_urgence_nom: string | null;
  contact_urgence_telephone: string | null;
  archived_at: string | null;
  motif_archivage: string | null;
  user_id: number | null;
  linked_account_email: string | null;
}

/** Ce que le dossier individuel ajoute à l'identité — éditable d'un bloc. */
export interface DossierIndividuel {
  fonction_id?: number | null;
  matricule?: string | null;
  date_naissance?: string | null;
  lieu_naissance?: string | null;
  sexe?: "F" | "M" | null;
  nationalite?: string | null;
  etat_civil?: string | null;
  numero_piece_identite?: string | null;
  date_embauche?: string | null;
  contact_urgence_nom?: string | null;
  contact_urgence_telephone?: string | null;
}

export async function getRootGroup(): Promise<GroupDetail> {
  const response = await apiFetch("/api/groups/root");

  return parseResponse(response);
}

export async function getGroup(id: number): Promise<GroupDetail> {
  const response = await apiFetch(`/api/groups/${id}`);

  return parseResponse(response);
}

export async function listGroupOptions(): Promise<GroupOption[]> {
  const response = await apiFetch("/api/groups");

  return parseResponse(response);
}

export async function createGroup(data: {
  name: string;
  parent_id: number;
  manager_id?: number | null;
}): Promise<GroupDetail> {
  const response = await apiFetch("/api/groups", { method: "POST", body: data });

  return parseResponse(response);
}

export async function updateGroup(
  id: number,
  data: { name: string; manager_id: number | null }
): Promise<GroupDetail> {
  const response = await apiFetch(`/api/groups/${id}`, { method: "PATCH", body: data });

  return parseResponse(response);
}

export async function listEmployees(options: { archives?: boolean } = {}): Promise<Employee[]> {
  const response = await apiFetch(options.archives ? "/api/employees?archives=true" : "/api/employees");

  return parseResponse(response);
}

export async function getEmployee(id: number): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${id}`);

  return parseResponse(response);
}

export async function updateEmployee(
  id: number,
  data: DossierIndividuel & {
    first_name?: string;
    last_name?: string;
    email?: string;
    job_title?: string | null;
    group_id?: number;
    address?: string | null;
    phone?: string | null;
  }
): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${id}`, { method: "PATCH", body: data });

  return parseResponse(response);
}

export async function createEmployee(data: DossierIndividuel & {
  first_name: string;
  last_name: string;
  email: string;
  group_id: number;
  job_title?: string;
  address?: string;
  phone?: string;
}): Promise<Employee> {
  const response = await apiFetch("/api/employees", { method: "POST", body: data });

  return parseResponse(response);
}

export interface EmployeeDocument {
  id: number;
  category: string | null;
  filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_by_user_id: number | null;
  created_at: string;
}

export async function listEmployeeDocuments(employeeId: number): Promise<EmployeeDocument[]> {
  const response = await apiFetch(`/api/employees/${employeeId}/documents`);

  return parseResponse(response);
}

export async function uploadEmployeeDocument(
  employeeId: number,
  file: File,
  category: string
): Promise<EmployeeDocument> {
  const form = new FormData();
  form.append("file", file);
  form.append("category", category);

  // fetch brut (pas apiFetch) — body multipart, pas de JSON à chiffrer.
  const response = await fetch(`/api/employees/${employeeId}/documents`, {
    method: "POST",
    body: form,
  });

  return parseResponse(response);
}

export async function deleteEmployeeDocument(employeeId: number, documentId: number): Promise<void> {
  const response = await apiFetch(`/api/employees/${employeeId}/documents/${documentId}`, {
    method: "DELETE",
  });

  await parseResponse(response);
}

export function employeeDocumentContentUrl(employeeId: number, documentId: number): string {
  return `/api/employees/${employeeId}/documents/${documentId}/content`;
}

export interface Contract {
  id: number;
  contract_type: string;
  start_date: string;
  end_date: string | null;
  working_time_percent: number;
  base_salary: number;
  salary_period: string;
  currency: string;
  document_id: number | null;
  status: "upcoming" | "active" | "ended";
  created_at: string;
}

export interface ContractInput {
  contract_type: string;
  start_date: string;
  end_date?: string | null;
  working_time_percent?: number;
  base_salary: number;
  salary_period?: string;
  currency?: string;
  document_id?: number | null;
}

export async function listEmployeeContracts(employeeId: number): Promise<Contract[]> {
  const response = await apiFetch(`/api/employees/${employeeId}/contracts`);

  return parseResponse(response);
}

export async function createEmployeeContract(
  employeeId: number,
  data: ContractInput
): Promise<Contract> {
  const response = await apiFetch(`/api/employees/${employeeId}/contracts`, {
    method: "POST",
    body: data,
  });

  return parseResponse(response);
}

export async function updateEmployeeContract(
  employeeId: number,
  contractId: number,
  data: Partial<ContractInput>
): Promise<Contract> {
  const response = await apiFetch(`/api/employees/${employeeId}/contracts/${contractId}`, {
    method: "PATCH",
    body: data,
  });

  return parseResponse(response);
}

export interface AccountLinkCheckResult {
  exists: boolean;
  already_member?: boolean;
  user_id?: number;
  full_name?: string | null;
}

export async function checkEmployeeAccountLink(
  employeeId: number,
  email: string
): Promise<AccountLinkCheckResult> {
  const response = await apiFetch(`/api/employees/${employeeId}/account-link/check`, {
    method: "POST",
    body: { email },
  });

  return parseResponse(response);
}

export async function linkEmployeeAccount(
  employeeId: number,
  data: { email: string; password?: string; full_name?: string }
): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${employeeId}/account-link`, {
    method: "POST",
    body: data,
  });

  return parseResponse(response);
}

export async function unlinkEmployeeAccount(employeeId: number): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${employeeId}/account-link`, {
    method: "DELETE",
  });

  return parseResponse(response);
}

// ── Dossier : archivage ────────────────────────────────────────────────────

export async function archiveEmployee(id: number, motif: string | null): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${id}/archiver`, {
    method: "POST",
    body: { motif },
  });

  return parseResponse(response);
}

export async function unarchiveEmployee(id: number): Promise<Employee> {
  const response = await apiFetch(`/api/employees/${id}/desarchiver`, { method: "POST", body: {} });

  return parseResponse(response);
}

// ── Référentiel : fonctions ────────────────────────────────────────────────

export interface Fonction {
  id: number;
  name: string;
  description: string | null;
  archived_at: string | null;
  effectif: number;
}

export async function listFonctions(options: { archivees?: boolean } = {}): Promise<Fonction[]> {
  const response = await apiFetch(options.archivees ? "/api/fonctions?archivees=true" : "/api/fonctions");

  return parseResponse(response);
}

export async function createFonction(data: { name: string; description?: string | null }): Promise<Fonction> {
  const response = await apiFetch("/api/fonctions", { method: "POST", body: data });

  return parseResponse(response);
}

export async function updateFonction(
  id: number,
  data: { name?: string; description?: string | null }
): Promise<Fonction> {
  const response = await apiFetch(`/api/fonctions/${id}`, { method: "PATCH", body: data });

  return parseResponse(response);
}

export async function setFonctionArchivee(id: number, archivee: boolean): Promise<Fonction> {
  const response = await apiFetch(`/api/fonctions/${id}/${archivee ? "archiver" : "desarchiver"}`, {
    method: "POST",
    body: {},
  });

  return parseResponse(response);
}

// ── Congés et permissions ──────────────────────────────────────────────────

export type StatutConge = "EN_ATTENTE" | "APPROUVE" | "REFUSE" | "ANNULE";

export interface Conge {
  id: number;
  employee_id: number;
  employee_name: string;
  type_conge: string;
  type_libelle: string;
  date_debut: string;
  date_fin: string;
  jours_ouvres: number;
  motif: string | null;
  statut: StatutConge;
  par_circuit: boolean;
  decide_le: string | null;
  commentaire_decision: string | null;
  created_at: string;
}

export interface CongeDemande {
  type_conge: string;
  date_debut: string;
  date_fin: string;
  motif?: string | null;
}

export interface Option {
  value: string;
  label: string;
}

export async function listTypesConge(): Promise<Option[]> {
  const response = await apiFetch("/api/conges/types");

  return parseResponse(response);
}

export async function listMesConges(): Promise<Conge[]> {
  const response = await apiFetch("/api/conges/mine");

  return parseResponse(response);
}

export async function demanderConge(data: CongeDemande): Promise<Conge> {
  const response = await apiFetch("/api/conges/mine", { method: "POST", body: data });

  return parseResponse(response);
}

export async function listConges(filtres: { statut?: StatutConge; employee_id?: number; annee?: number } = {}): Promise<Conge[]> {
  const params = new URLSearchParams();
  if (filtres.statut) params.set("statut", filtres.statut);
  if (filtres.employee_id !== undefined) params.set("employee_id", String(filtres.employee_id));
  if (filtres.annee !== undefined) params.set("annee", String(filtres.annee));
  const qs = params.toString();
  const response = await apiFetch(qs ? `/api/conges?${qs}` : "/api/conges");

  return parseResponse(response);
}

export async function enregistrerConge(data: CongeDemande & { employee_id: number }): Promise<Conge> {
  const response = await apiFetch("/api/conges", { method: "POST", body: data });

  return parseResponse(response);
}

export async function deciderConge(
  id: number,
  decision: "approve" | "reject",
  commentaire?: string | null
): Promise<Conge> {
  const response = await apiFetch(`/api/conges/${id}/decision`, {
    method: "POST",
    body: { decision, commentaire: commentaire ?? null },
  });

  return parseResponse(response);
}

export async function annulerConge(id: number): Promise<Conge> {
  const response = await apiFetch(`/api/conges/${id}/annuler`, { method: "POST", body: {} });

  return parseResponse(response);
}

// ── Présences ──────────────────────────────────────────────────────────────

export type StatutPresence = "PRESENT" | "RETARD" | "ABSENT" | "ABSENCE_JUSTIFIEE";

export interface LignePresence {
  employee_id: number;
  employee_name: string;
  matricule: string | null;
  group_name: string;
  statut: StatutPresence | null;
  heure_arrivee: string | null;
  commentaire: string | null;
  conge: string | null;
}

export interface Releve {
  jour: string;
  lignes: LignePresence[];
}

export async function getReleve(jour: string): Promise<Releve> {
  const response = await apiFetch(`/api/presences?jour=${jour}`);

  return parseResponse(response);
}

export async function enregistrerReleve(
  jour: string,
  lignes: { employee_id: number; statut: StatutPresence | null; heure_arrivee?: string | null; commentaire?: string | null }[]
): Promise<Releve> {
  const response = await apiFetch("/api/presences", { method: "PUT", body: { jour, lignes } });

  return parseResponse(response);
}

export interface SyntheseLigne {
  employee_id: number;
  employee_name: string;
  present: number;
  retard: number;
  absent: number;
  absence_justifiee: number;
  jours_conge: number;
  non_releves: number;
}

export interface Synthese {
  debut: string;
  fin: string;
  jours_ouvres: number;
  lignes: SyntheseLigne[];
}

export async function getSynthesePresences(debut: string, fin: string): Promise<Synthese> {
  const response = await apiFetch(`/api/presences/synthese?debut=${debut}&fin=${fin}`);

  return parseResponse(response);
}

// ── Suivi de carrière ──────────────────────────────────────────────────────

export type TypeEvenement = "EVALUATION" | "FORMATION" | "SANCTION" | "DEPART";

export interface EvenementCarriere {
  id: number;
  employee_id: number;
  employee_name: string;
  type_evenement: TypeEvenement;
  type_libelle: string;
  categorie: string;
  categorie_libelle: string;
  intitule: string;
  date_debut: string;
  date_fin: string | null;
  resultat: string | null;
  resultat_libelle: string | null;
  organisme: string | null;
  commentaire: string | null;
  created_at: string;
}

export interface EvenementInput {
  type_evenement: Exclude<TypeEvenement, "DEPART">;
  categorie: string;
  intitule: string;
  date_debut: string;
  date_fin?: string | null;
  resultat?: string | null;
  organisme?: string | null;
  commentaire?: string | null;
}

export interface ReferencesCarriere {
  types: Option[];
  categories: Record<TypeEvenement, Option[]>;
  appreciations: Option[];
  statuts_formation: Option[];
}

export async function getReferencesCarriere(): Promise<ReferencesCarriere> {
  return parseResponse(await apiFetch("/api/carriere/references"));
}

export async function listCarriereAgent(employeeId: number): Promise<EvenementCarriere[]> {
  return parseResponse(await apiFetch(`/api/employees/${employeeId}/carriere`));
}

export async function listEvenements(type: TypeEvenement | "", annee: number): Promise<EvenementCarriere[]> {
  const params = new URLSearchParams({ annee: String(annee) });
  if (type) params.set("type_evenement", type);
  return parseResponse(await apiFetch(`/api/carriere?${params}`));
}

export async function createEvenement(employeeId: number, data: EvenementInput): Promise<EvenementCarriere> {
  return parseResponse(await apiFetch(`/api/employees/${employeeId}/carriere`, { method: "POST", body: data }));
}

export async function updateEvenement(
  id: number,
  data: Partial<Omit<EvenementInput, "type_evenement">>
): Promise<EvenementCarriere> {
  return parseResponse(await apiFetch(`/api/carriere/${id}`, { method: "PATCH", body: data }));
}

export async function deleteEvenement(id: number): Promise<void> {
  const response = await apiFetch(`/api/carriere/${id}`, { method: "DELETE" });
  if (!response.ok) await parseResponse(response);
}

export async function enregistrerDepart(
  employeeId: number,
  data: { categorie: string; date_depart: string; commentaire?: string | null }
): Promise<EvenementCarriere> {
  return parseResponse(await apiFetch(`/api/employees/${employeeId}/depart`, { method: "POST", body: data }));
}

// ── Recrutement ────────────────────────────────────────────────────────────

export type StatutPoste = "OUVERT" | "POURVU" | "FERME";
export type EtapeCandidature = "RECUE" | "PRESELECTIONNEE" | "ENTRETIEN" | "RETENUE" | "EMBAUCHEE" | "REFUSEE";

export interface Poste {
  id: number;
  intitule: string;
  fonction_id: number | null;
  fonction_name: string | null;
  group_id: number | null;
  group_name: string | null;
  nombre_postes: number;
  description: string | null;
  statut: StatutPoste;
  statut_libelle: string;
  date_ouverture: string;
  date_limite: string | null;
  candidatures: number;
  par_etape: Record<EtapeCandidature, number>;
}

export interface PosteInput {
  intitule: string;
  fonction_id?: number | null;
  group_id?: number | null;
  nombre_postes?: number;
  description?: string | null;
  date_limite?: string | null;
}

export interface Candidature {
  id: number;
  poste_id: number;
  prenom: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  etape: EtapeCandidature;
  etape_libelle: string;
  notes: string | null;
  date_reception: string;
  employee_id: number | null;
}

export interface CandidatureInput {
  prenom: string;
  nom: string;
  email?: string | null;
  telephone?: string | null;
  notes?: string | null;
}

export async function getReferencesRecrutement(): Promise<{ statuts: Option[]; etapes: Option[] }> {
  return parseResponse(await apiFetch("/api/recrutement/references"));
}

export async function listPostes(): Promise<Poste[]> {
  return parseResponse(await apiFetch("/api/postes"));
}

export async function createPoste(data: PosteInput): Promise<Poste> {
  return parseResponse(await apiFetch("/api/postes", { method: "POST", body: data }));
}

export async function updatePoste(id: number, data: Partial<PosteInput> & { statut?: StatutPoste }): Promise<Poste> {
  return parseResponse(await apiFetch(`/api/postes/${id}`, { method: "PATCH", body: data }));
}

export async function listCandidatures(posteId: number): Promise<Candidature[]> {
  return parseResponse(await apiFetch(`/api/postes/${posteId}/candidatures`));
}

export async function createCandidature(posteId: number, data: CandidatureInput): Promise<Candidature> {
  return parseResponse(await apiFetch(`/api/postes/${posteId}/candidatures`, { method: "POST", body: data }));
}

export async function updateCandidature(
  id: number,
  data: Partial<CandidatureInput> & { etape?: EtapeCandidature }
): Promise<Candidature> {
  return parseResponse(await apiFetch(`/api/candidatures/${id}`, { method: "PATCH", body: data }));
}

export async function embaucherCandidature(
  id: number,
  data: { email?: string | null; group_id?: number | null; matricule?: string | null; date_embauche?: string | null }
): Promise<Candidature> {
  return parseResponse(await apiFetch(`/api/candidatures/${id}/embaucher`, { method: "POST", body: data }));
}
