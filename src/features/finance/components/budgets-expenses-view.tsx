"use client";

import {
  AlertCircleIcon,
  CheckIcon,
  Loader2Icon,
  PlusIcon,
  ReceiptIcon,
  Trash2Icon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/site";
import { type ExpenseCategory } from "@/db/schema/finance";
import {
  createExpenseAction,
  deleteExpenseAction,
  reviewExpenseAction,
} from "@/features/finance/actions";
import { formatDuration, formatIsoDate, formatMoney, getTodayIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  createExpenseSchema,
  EXPENSE_CATEGORY_META,
  EXPENSE_CATEGORY_VALUES,
  EXPENSE_STATUS_META,
} from "@/lib/validations/finance";
import {
  type ExpenseListItem,
  type ProjectFinancialSummary,
} from "@/server/services/finance.service";

import { type FinanceProjectOption } from "./time-tracker-view";

type BudgetsExpensesViewProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  currentUserId: string;
  canViewBudgets: boolean;
  canApprove: boolean;
  budgets: ProjectFinancialSummary[];
  expenses: ExpenseListItem[];
  projects: FinanceProjectOption[];
};

export function BudgetsExpensesView({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  currentUserId,
  canViewBudgets,
  canApprove,
  budgets,
  expenses,
  projects,
}: BudgetsExpensesViewProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [expenseDate, setExpenseDate] = useState(() => getTodayIsoDate());
  const [category, setCategory] = useState<ExpenseCategory>("software");
  const [vendor, setVendor] = useState("");
  const [description, setDescription] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [billable, setBillable] = useState(true);
  const [receiptRef, setReceiptRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const [busyExpenseId, setBusyExpenseId] = useState<string | null>(null);
  const [expenseProjectFilter, setExpenseProjectFilter] = useState("all");

  const filteredExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => expenseProjectFilter === "all" || e.projectId === expenseProjectFilter,
      ),
    [expenseProjectFilter, expenses],
  );

  const portfolioStats = useMemo(() => {
    const totalBudgetCents = budgets.reduce((s, b) => s + (b.budgetCents ?? 0), 0);
    const totalBurnCents = budgets.reduce((s, b) => s + b.totalSpendCents, 0);
    const highBurnCount = budgets.filter(
      (b) => b.burnPercent !== null && b.burnPercent >= 80,
    ).length;
    const pendingExpenses = expenses.filter((e) => e.status === "submitted").length;
    return { totalBudgetCents, totalBurnCents, highBurnCount, pendingExpenses };
  }, [budgets, expenses]);

  async function handleCreateExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const amountNum = Number(amountStr.trim());
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError("Enter a valid positive amount.");
      return;
    }

    const parsed = createExpenseSchema.safeParse({
      organizationId,
      projectId,
      expenseDate,
      category,
      vendor,
      description,
      amountCents: Math.round(amountNum * 100),
      billable,
      receiptReference: receiptRef,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check expense fields.");
      return;
    }

    setPending(true);
    try {
      const res = await createExpenseAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setError(res.error.message);
        setPending(false);
        return;
      }

      toast.success("Expense recorded");
      setVendor("");
      setDescription("");
      setAmountStr("");
      setReceiptRef("");
      setCreateOpen(false);
      setPending(false);
      router.refresh();
    } catch {
      setError("Unable to record expense.");
      setPending(false);
    }
  }

  async function handleReview(expenseId: string, decision: "approved" | "rejected" | "reimbursed") {
    setBusyExpenseId(expenseId);
    try {
      const res = await reviewExpenseAction({ organizationId, expenseId, decision }, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success(`Expense marked ${decision}`);
        router.refresh();
      }
    } finally {
      setBusyExpenseId(null);
    }
  }

  async function handleDelete(expenseId: string) {
    setBusyExpenseId(expenseId);
    try {
      const res = await deleteExpenseAction({ organizationId, expenseId }, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success("Expense deleted");
        router.refresh();
      }
    } finally {
      setBusyExpenseId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Budgets &amp; Expenses</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor project budget burn across labor and expenses, and manage reimbursements.
          </p>
        </div>

        <Button
          disabled={projects.length === 0}
          onClick={() => {
            setError(null);
            setProjectId(projects[0]?.id ?? "");
            setCreateOpen(true);
          }}
        >
          <PlusIcon />
          Record expense
        </Button>
      </div>

      {canViewBudgets ? (
        <div className="meridian-metrics grid grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">Total active budgets</p>
            <p className="mt-1.5 text-2xl font-semibold tabular">
              {formatMoney(portfolioStats.totalBudgetCents, workspaceCurrency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Across {budgets.length} projects</p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">Billable spend</p>
            <p className="mt-1.5 text-2xl font-semibold tabular">
              {formatMoney(portfolioStats.totalBurnCents, workspaceCurrency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Labor + billable expenses</p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">High-burn projects</p>
            <p className="mt-1.5 text-2xl font-semibold tabular">{portfolioStats.highBurnCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">At or above 80% of budget</p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">Pending expenses</p>
            <p className="mt-1.5 text-2xl font-semibold tabular">
              {portfolioStats.pendingExpenses}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Awaiting manager review</p>
          </div>
        </div>
      ) : null}

      <Tabs defaultValue={canViewBudgets ? "budgets" : "expenses"} className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            {canViewBudgets ? (
              <TabsTrigger value="budgets">
                Project budgets
                <span className="ml-1.5 text-xs text-muted-foreground tabular">
                  {budgets.length}
                </span>
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="expenses">
              Expenses
              <span className="ml-1.5 text-xs text-muted-foreground tabular">
                {expenses.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <Select value={expenseProjectFilter} onValueChange={setExpenseProjectFilter}>
            <SelectTrigger className="h-8 w-48 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.key} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {canViewBudgets ? (
          <TabsContent value="budgets">
            <div className="overflow-hidden rounded-xl border bg-card">
              {budgets.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <WalletIcon className="size-5 text-muted-foreground" />
                  <p className="mt-3 text-sm font-medium">No active projects</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Create a project with a budget to monitor real-time burn here.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Project</TableHead>
                      <TableHead className="hidden md:table-cell">Hours</TableHead>
                      <TableHead className="text-right">Labor + Expenses</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Budget</TableHead>
                      <TableHead className="w-44">Burn</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {budgets.map((row) => {
                      const pct = row.burnPercent;
                      const barWidth = pct !== null ? Math.min(100, pct) : 0;
                      return (
                        <TableRow key={row.projectId}>
                          <TableCell>
                            <Link
                              href={routes.workspaceProject(workspaceSlug, row.projectId)}
                              className="group block"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs text-muted-foreground">
                                  {row.projectKey}
                                </span>
                                <span className="text-sm font-medium group-hover:text-brand">
                                  {row.projectName}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {row.clientName ?? "Internal"}
                              </p>
                            </Link>
                          </TableCell>
                          <TableCell className="hidden font-mono text-xs text-muted-foreground tabular md:table-cell">
                            {formatDuration(row.totalMinutes)}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular">
                            <p className="font-medium text-foreground">
                              {formatMoney(row.totalSpendCents, row.currency)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatMoney(row.laborValueCents, row.currency)} labor ·{" "}
                              {formatMoney(row.billableExpensesCents, row.currency)} exp
                            </p>
                          </TableCell>
                          <TableCell className="hidden text-right text-xs text-muted-foreground tabular sm:table-cell">
                            {formatMoney(row.budgetCents, row.currency)}
                          </TableCell>
                          <TableCell>
                            {pct !== null ? (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span
                                    className={cn(
                                      "font-medium tabular",
                                      pct > 100
                                        ? "text-destructive"
                                        : pct >= 80
                                          ? "text-warning"
                                          : "text-foreground",
                                    )}
                                  >
                                    {pct}%
                                  </span>
                                  <span className="text-[11px] text-muted-foreground tabular">
                                    {row.remainingBudgetCents !== null &&
                                    row.remainingBudgetCents < 0
                                      ? `${formatMoney(Math.abs(row.remainingBudgetCents), row.currency)} over`
                                      : `${formatMoney(row.remainingBudgetCents, row.currency)} left`}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    style={{ width: `${barWidth}%` }}
                                    className={cn(
                                      "h-full rounded-full transition-all",
                                      pct > 100
                                        ? "bg-destructive"
                                        : pct >= 80
                                          ? "bg-warning"
                                          : "bg-brand",
                                    )}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">No budget set</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </TabsContent>
        ) : null}

        <TabsContent value="expenses">
          <div className="overflow-hidden rounded-xl border bg-card">
            {filteredExpenses.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <ReceiptIcon className="size-5 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">No expenses recorded</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Record project expenses (software, travel, contractors, hosting) to include them
                  in project burn and approvals.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead>Expense</TableHead>
                    <TableHead className="hidden md:table-cell">Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredExpenses.map((exp) => {
                    const statusMeta = EXPENSE_STATUS_META[exp.status];
                    const busy = busyExpenseId === exp.id;
                    const canDeleteRow =
                      canApprove ||
                      (exp.userId === currentUserId &&
                        exp.status !== "approved" &&
                        exp.status !== "reimbursed");

                    return (
                      <TableRow key={exp.id}>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular">
                          {formatIsoDate(exp.expenseDate)}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{exp.description}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <Link
                              href={routes.workspaceProject(workspaceSlug, exp.projectId)}
                              className="font-mono hover:text-foreground hover:underline"
                            >
                              {exp.projectKey}
                            </Link>
                            {exp.vendor ? <span>· {exp.vendor}</span> : null}
                            <span>· {exp.billable ? "Billable" : "Internal"}</span>
                            {canViewBudgets ? <span>· {exp.userName}</span> : null}
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="secondary" className="font-normal">
                            {EXPENSE_CATEGORY_META[exp.category].label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="gap-1.5 font-normal">
                            <span
                              aria-hidden="true"
                              className={cn("size-1.5 rounded-full", statusMeta.dotClass)}
                            />
                            {statusMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-medium tabular">
                          {formatMoney(exp.amountCents, exp.currency)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canApprove && exp.status === "submitted" ? (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={busy}
                                  onClick={() => handleReview(exp.id, "approved")}
                                  title="Approve"
                                >
                                  <CheckIcon className="text-success" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={busy}
                                  onClick={() => handleReview(exp.id, "rejected")}
                                  title="Reject"
                                >
                                  <XIcon className="text-destructive" />
                                </Button>
                              </>
                            ) : null}
                            {canDeleteRow ? (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                disabled={busy}
                                onClick={() => handleDelete(exp.id)}
                                aria-label="Delete expense"
                              >
                                {busy ? (
                                  <Loader2Icon className="animate-spin" />
                                ) : (
                                  <Trash2Icon className="text-muted-foreground hover:text-destructive" />
                                )}
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Record Expense Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Record expense</DialogTitle>
            <DialogDescription>
              Log a billable or internal project expense for budget tracking and approval.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateExpense} className="space-y-4" noValidate>
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-project">Project</Label>
                <Select value={projectId} onValueChange={setProjectId} disabled={pending}>
                  <SelectTrigger id="exp-project" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.key} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-date">Date</Label>
                <Input
                  id="exp-date"
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  disabled={pending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-cat">Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as ExpenseCategory)}
                  disabled={pending}
                >
                  <SelectTrigger id="exp-cat" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORY_VALUES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {EXPENSE_CATEGORY_META[c].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-amount">
                  Amount ({projects.find((p) => p.id === projectId)?.currency ?? workspaceCurrency})
                </Label>
                <Input
                  id="exp-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="450.00"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  disabled={pending}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-vendor">Vendor (optional)</Label>
                <Input
                  id="exp-vendor"
                  placeholder="Vercel, AWS, Figma..."
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  disabled={pending}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Client billing</Label>
                <button
                  type="button"
                  onClick={() => setBillable((b) => !b)}
                  disabled={pending}
                  className={cn(
                    "flex h-9 w-full items-center justify-center rounded-md border text-xs font-medium transition-colors",
                    billable
                      ? "border-brand/40 bg-brand/10 text-foreground"
                      : "border-border bg-subtle text-muted-foreground",
                  )}
                >
                  {billable ? "Billable to client" : "Internal cost"}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-desc">Description</Label>
              <Input
                id="exp-desc"
                placeholder="Production staging infrastructure — Q1"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={pending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-ref">Receipt / invoice reference (optional)</Label>
              <Input
                id="exp-ref"
                placeholder="INV-2026-0042"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                disabled={pending}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2Icon className="animate-spin" /> : <ReceiptIcon />}
                Record expense
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
