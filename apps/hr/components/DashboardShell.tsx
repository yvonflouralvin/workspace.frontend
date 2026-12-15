"use client";

import { useSessionStore } from "@repo/auth/store/session.store";
import { usePermissions } from "@repo/auth/hooks/usePermissions";
import { useLogout } from "@repo/auth/hooks/useLogout";
import { AppShell } from "@repo/ui/shell/AppShell";
import { Sidebar } from "@repo/ui/shell/Sidebar";
import { TopBar } from "@repo/ui/shell/TopBar";
import { NotificationBell } from "@repo/notifications/NotificationBell";
import { UserFooter } from "@repo/ui/shell/UserFooter";
import { WorkspaceSwitcher } from "@repo/ui/WorkspaceSwitcher";
import { appsAutorisees, HR_SHELL } from "@repo/ui/shell/platform";
import { useSearch } from "@repo/ui/shell/useSearch";
import {
  HomeOutlined,
  PeopleAltOutlined,
  CorporateFareOutlined,
  AccountTreeOutlined,
  SettingsOutlined,
  EventAvailableOutlined,
  FactCheckOutlined,
  BadgeOutlined,
  WorkOutlineOutlined,
  TimelineOutlined,
  InsightsOutlined,
} from "@mui/icons-material";
import type { NavItem } from "@repo/ui/types/shell";
import { menuDeSession } from "@repo/ui/shell/AccueilApp";
import { domaineDepose } from "@repo/network/config";

// Chaque entrée porte la permission qui l'ouvre. Sans elle, le menu affiche des
// portes verrouillées : l'utilisateur clique, prend un 403, et croit que son
// compte est cassé. L'ORDRE compte aussi — c'est celui dans lequel la porte
// d'entrée de l'app cherche où atterrir (cf. `AccueilApp`).
export const NAV_ITEMS: NavItem[] = [
  { label: "Accueil", href: domaineDepose("workspace") ?? process.env.NEXT_PUBLIC_WORKSPACE_DOMAIN ?? "http://localhost:3005", icon: <HomeOutlined style={{ fontSize: 20 }} />, exact: true, accueil: true },
  { label: "Départements", href: "/", icon: <CorporateFareOutlined style={{ fontSize: 20 }} />, exact: true, permission: "hr.departments.view" },
  { label: "Organigramme", href: "/groups", icon: <AccountTreeOutlined style={{ fontSize: 20 }} />, permission: "hr.departments.view" },
  { label: "Employés", href: "/employees", icon: <PeopleAltOutlined style={{ fontSize: 20 }} />, permission: "hr.employees.view" },
  { label: "Fonctions", href: "/fonctions", icon: <BadgeOutlined style={{ fontSize: 20 }} />, permission: "hr.employees.view" },
  // Sans permission : chaque agent pose ses propres congés, comme il lit son
  // propre dossier. La page montre le reste à qui a `hr.leaves.view`.
  { label: "Congés", href: "/conges", icon: <EventAvailableOutlined style={{ fontSize: 20 }} /> },
  { label: "Présences", href: "/presences", icon: <FactCheckOutlined style={{ fontSize: 20 }} />, permission: "hr.attendance.view" },
  { label: "Carrière", href: "/carriere", icon: <TimelineOutlined style={{ fontSize: 20 }} />, permission: "hr.careers.view" },
  { label: "Recrutement", href: "/recrutement", icon: <WorkOutlineOutlined style={{ fontSize: 20 }} />, permission: "hr.recruitment.view" },
  // Les rapports RH vivent dans l'app dashboard (contrat de reporting) : un lien,
  // pas une seconde implémentation des mêmes chiffres.
  { label: "Rapports", href: `${domaineDepose("dashboard") ?? process.env.NEXT_PUBLIC_AUTH_API_DASHBOARD_DOMAIN ?? "http://localhost:3012"}/hr/rh`, icon: <InsightsOutlined style={{ fontSize: 20 }} />, permission: "hr.employees.view" },
  { label: "Paramètres", href: "/parametres", icon: <SettingsOutlined style={{ fontSize: 20 }} />, permission: "hr.contracts.manage" },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user } = useSessionStore();
  const { can } = usePermissions();
  // « Accueil » mène chez CE membre : Workspace par défaut, sa page de
  // démarrage quand son groupe lui en a donné une.
  const landingAppKey = useSessionStore((s) => s.accueil?.landing_app_key);
  const appsActifs = useSessionStore((s) => s.activeWorkspace?.apps_actifs);
  const handleLogout = useLogout();
  const handleSearch = useSearch();

  const userSummary = user
    ? { id: user.id, username: user.username, email: user.email }
    : null;

  const visibleApps = appsAutorisees(can, appsActifs);

  return (
    <AppShell
      sidebar={
        <Sidebar
          topSlot={<WorkspaceSwitcher filterPermission="hr.access" />}
          navItems={menuDeSession(NAV_ITEMS, can, landingAppKey)}
          bottomSlot={<UserFooter user={userSummary} onLogout={handleLogout} />}
        />
      }
      topBar={
        <TopBar
          notifications={<NotificationBell basePath="/api/notifications" />}
          apps={visibleApps}
          allAppsUrl="/"
          user={userSummary}
          preferencesUrl="/"
          onLogout={handleLogout}
          onSearch={handleSearch}
          {...HR_SHELL}
        />
      }
    >
      {children}
    </AppShell>
  );
}
