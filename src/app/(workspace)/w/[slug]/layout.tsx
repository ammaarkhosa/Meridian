import { type ReactNode, Suspense } from "react";

import { LayoutMotion } from "@/components/motion/layout-motion";
import { WorkspaceShell } from "@/features/workspaces/components/workspace-shell";
import { WorkspaceShellSkeleton } from "@/features/workspaces/components/workspace-shell-skeleton";
import { hasPermission } from "@/server/lib/permissions";
import { listUserNotifications } from "@/server/services/notification.service";
import { requireWorkspaceAccess } from "@/server/session";

export default function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<WorkspaceShellSkeleton />}>
      <WorkspaceLayoutLoader params={params}>{children}</WorkspaceLayoutLoader>
    </Suspense>
  );
}

async function WorkspaceLayoutLoader({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { session, organization, membership, organizations } = await requireWorkspaceAccess(slug);
  const notificationData = await listUserNotifications(session.user.id, organization.id, 15);

  return (
    <LayoutMotion>
      <WorkspaceShell
        workspace={{
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          role: membership.role,
        }}
        workspaces={organizations.map((org) => ({
          id: org.id,
          name: org.name,
          slug: org.slug,
          role: org.role,
        }))}
        user={{
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
        }}
        canViewClients={hasPermission(membership.role, "client:view")}
        canViewTime={hasPermission(membership.role, "time:view")}
        canViewFinance={hasPermission(membership.role, "expense:log")}
        canViewReports={hasPermission(membership.role, "report:view")}
        canViewAutomations={hasPermission(membership.role, "automation:view")}
        canViewTeam={hasPermission(membership.role, "member:view")}
        canViewActivity={hasPermission(membership.role, "activity:view")}
        notifications={notificationData.items}
        unreadNotificationsCount={notificationData.unreadCount}
      >
        {children}
      </WorkspaceShell>
    </LayoutMotion>
  );
}
