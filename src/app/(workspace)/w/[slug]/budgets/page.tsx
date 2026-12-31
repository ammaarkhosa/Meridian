import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { BudgetsExpensesView } from "@/features/finance/components/budgets-expenses-view";
import { hasPermission } from "@/server/lib/permissions";
import { listExpenses, listProjectFinancialSummaries } from "@/server/services/finance.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Budgets & Expenses",
};

export default function BudgetsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<BudgetsSkeleton />}>
      <BudgetsContent params={params} />
    </Suspense>
  );
}

async function BudgetsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "expense:log")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Budget and expense management is restricted to internal workspace roles.
        </p>
      </div>
    );
  }

  const canViewBudgets = hasPermission(membership.role, "budget:view");
  const [budgets, expenses, projects] = await Promise.all([
    canViewBudgets
      ? listProjectFinancialSummaries(session.user.id, organization.id)
      : Promise.resolve([]),
    listExpenses(session.user.id, organization.id),
    listProjects(session.user.id, organization.id),
  ]);

  return (
    <FadeIn>
      <BudgetsExpensesView
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        workspaceCurrency={organization.currency}
        currentUserId={session.user.id}
        canViewBudgets={canViewBudgets}
        canApprove={hasPermission(membership.role, "approval:decide")}
        budgets={budgets}
        expenses={expenses}
        projects={projects
          .filter((p) => p.status !== "archived")
          .map((p) => ({ id: p.id, key: p.key, name: p.name, currency: p.currency }))}
      />
    </FadeIn>
  );
}

function BudgetsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
