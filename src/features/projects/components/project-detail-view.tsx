"use client";

import {
  ActivityIcon,
  AlertCircleIcon,
  ArrowLeftIcon,
  Building2Icon,
  CalendarIcon,
  CheckSquareIcon,
  FlagIcon,
  KanbanIcon,
  ListTodoIcon,
  Loader2Icon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import { type ProjectMemberRole } from "@/db/schema/projects";
import { type TaskStatus } from "@/db/schema/tasks";
import {
  addProjectMemberAction,
  removeProjectMemberAction,
  updateProjectMemberAction,
} from "@/features/projects/actions";
import { CreateTaskDialog } from "@/features/tasks/components/create-task-dialog";
import { ProjectBoard } from "@/features/tasks/components/project-board";
import { ProjectGanttTimeline } from "@/features/tasks/components/project-gantt-timeline";
import { ProjectMilestonesView } from "@/features/tasks/components/project-milestones-view";
import { ProjectTaskList } from "@/features/tasks/components/project-task-list";
import { TaskDetailSheet } from "@/features/tasks/components/task-detail-sheet";
import {
  formatDateTime,
  formatDuration,
  formatIsoDate,
  formatMoney,
  getInitials,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  PROJECT_BILLING_META,
  PROJECT_MEMBER_ROLE_META,
  PROJECT_MEMBER_ROLE_VALUES,
} from "@/lib/validations/project";
import { type ActivityItem } from "@/server/services/activity.service";
import { type ProjectFinancialSummary } from "@/server/services/finance.service";
import { type ProjectMilestoneItem } from "@/server/services/milestone.service";
import { type ProjectDetail, type ProjectMemberItem } from "@/server/services/project.service";
import { type ProjectTaskItem } from "@/server/services/task.service";

import { ProjectHealthBadge, ProjectPriorityBadge, ProjectStatusBadge } from "./project-badges";
import {
  ProjectForm,
  type ProjectFormClientOption,
  type ProjectFormMemberOption,
} from "./project-form";

type ProjectDetailViewProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  canViewClients: boolean;
  currentUserId: string;
  project: ProjectDetail;
  clients: ProjectFormClientOption[];
  workspaceMembers: ProjectFormMemberOption[];
  tasks: ProjectTaskItem[];
  milestones: ProjectMilestoneItem[];
  canCreateTasks: boolean;
  canEditTasks: boolean;
  canDeleteTasks: boolean;
  canManageMilestones: boolean;
  activity: ActivityItem[];
  financialSummary: ProjectFinancialSummary | null;
  initialTab?: string;
  initialTaskId?: string;
};

export function ProjectDetailView({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  canViewClients,
  currentUserId,
  project,
  clients,
  workspaceMembers,
  tasks,
  milestones,
  canCreateTasks,
  canEditTasks,
  canDeleteTasks,
  canManageMilestones,
  activity,
  financialSummary,
  initialTab,
  initialTaskId,
}: ProjectDetailViewProps) {
  const router = useRouter();
  const validTabs = new Set(["tasks", "board", "milestones", "overview", "team", "settings"]);
  const defaultTab = initialTab && validTabs.has(initialTab) ? initialTab : "tasks";

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(initialTaskId ?? null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [createTaskStatus, setCreateTaskStatus] = useState<TaskStatus>("todo");

  const [addOpen, setAddOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<ProjectMemberRole>("contributor");
  const [allocationStr, setAllocationStr] = useState("");
  const [rateStr, setRateStr] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);

  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<ProjectMemberItem | null>(null);

  const selectedTask = useMemo(
    () => (selectedTaskId ? (tasks.find((t) => t.id === selectedTaskId) ?? null) : null),
    [selectedTaskId, tasks],
  );

  const unassignedMembers = useMemo(() => {
    const assignedIds = new Set(project.members.map((m) => m.userId));
    return workspaceMembers.filter((m) => !assignedIds.has(m.userId));
  }, [project.members, workspaceMembers]);

  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const pm of project.members) map.set(pm.userId, pm.name);
    for (const wm of workspaceMembers) map.set(wm.userId, wm.name);
    return Array.from(map.entries()).map(([userId, name]) => ({ userId, name }));
  }, [project.members, workspaceMembers]);

  const milestoneOptions = useMemo(
    () => milestones.map((m) => ({ id: m.id, name: m.name })),
    [milestones],
  );

  const taskStats = useMemo(() => {
    const activeTasks = tasks.filter((t) => t.status !== "canceled");
    const done = activeTasks.filter((t) => t.status === "done").length;
    const blocked = activeTasks.filter((t) => t.isBlocked).length;
    const total = activeTasks.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, blocked, pct };
  }, [tasks]);

  function openQuickCreateTask(status: TaskStatus = "todo") {
    setCreateTaskStatus(status);
    setCreateTaskOpen(true);
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    if (!selectedUserId) {
      setAddError("Select a workspace member to assign.");
      return;
    }

    const allocationPercent =
      allocationStr.trim() === "" ? null : Math.round(Number(allocationStr.trim()));
    if (
      allocationPercent !== null &&
      (!Number.isFinite(allocationPercent) || allocationPercent < 0 || allocationPercent > 100)
    ) {
      setAddError("Allocation must be between 0 and 100%.");
      return;
    }

    const hourlyRateCents = rateStr.trim() === "" ? null : Math.round(Number(rateStr.trim()) * 100);
    if (hourlyRateCents !== null && (!Number.isFinite(hourlyRateCents) || hourlyRateCents < 0)) {
      setAddError("Enter a valid non-negative hourly rate.");
      return;
    }

    setAddPending(true);
    try {
      const res = await addProjectMemberAction(
        {
          organizationId,
          projectId: project.id,
          userId: selectedUserId,
          role: selectedRole,
          allocationPercent,
          hourlyRateCents,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        setAddError(res.error.message);
        setAddPending(false);
        return;
      }

      toast.success("Member assigned to project");
      setAddOpen(false);
      setAddPending(false);
      router.refresh();
    } catch {
      setAddError("Could not assign member.");
      setAddPending(false);
    }
  }

  async function handleRoleChange(member: ProjectMemberItem, nextRole: ProjectMemberRole) {
    if (member.role === nextRole) return;
    setBusyMemberId(member.id);
    try {
      const res = await updateProjectMemberAction(
        {
          organizationId,
          projectId: project.id,
          projectMemberId: member.id,
          role: nextRole,
          allocationPercent: member.allocationPercent,
          hourlyRateCents: member.hourlyRateCents,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        toast.success(`Updated ${member.name} to ${PROJECT_MEMBER_ROLE_META[nextRole].label}`);
        router.refresh();
      }
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!memberToRemove) return;
    const target = memberToRemove;
    setMemberToRemove(null);
    setBusyMemberId(target.id);
    try {
      const res = await removeProjectMemberAction(
        {
          organizationId,
          projectId: project.id,
          projectMemberId: target.id,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        toast.success(`Removed ${target.name} from project`);
        router.refresh();
      }
    } finally {
      setBusyMemberId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link
          href={routes.workspaceProjects(workspaceSlug)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" />
          Projects
        </Link>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                {project.key}
              </Badge>
              <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ProjectStatusBadge status={project.status} />
              <ProjectHealthBadge health={project.health} />
              <ProjectPriorityBadge priority={project.priority} />
              {canViewClients && project.client ? (
                <Link
                  href={routes.workspaceClient(workspaceSlug, project.client.id)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  <Building2Icon className="size-3" />
                  {project.client.name}
                </Link>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {project.client?.name ?? "Internal project"}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canCreateTasks ? (
              <Button size="sm" onClick={() => openQuickCreateTask("todo")}>
                <PlusIcon />
                New task
              </Button>
            ) : null}
            {project.canManageMembers ? (
              <Button
                size="sm"
                variant="outline"
                disabled={unassignedMembers.length === 0}
                onClick={() => {
                  setSelectedUserId(unassignedMembers[0]?.userId ?? "");
                  setSelectedRole("contributor");
                  setAllocationStr("");
                  setRateStr("");
                  setAddError(null);
                  setAddOpen(true);
                }}
              >
                <UserPlusIcon />
                Assign member
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue={defaultTab} className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="tasks">
            <ListTodoIcon className="mr-1.5 size-3.5" />
            List
            <span className="ml-1.5 text-xs text-muted-foreground tabular">{tasks.length}</span>
          </TabsTrigger>
          <TabsTrigger value="board">
            <KanbanIcon className="mr-1.5 size-3.5" />
            Board
          </TabsTrigger>
          <TabsTrigger value="milestones">
            <FlagIcon className="mr-1.5 size-3.5" />
            Timeline
            <span className="ml-1.5 text-xs text-muted-foreground tabular">
              {milestones.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="team">
            Team
            <span className="ml-1.5 text-xs text-muted-foreground tabular">
              {project.members.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks">
          <ProjectTaskList
            organizationId={organizationId}
            workspaceSlug={workspaceSlug}
            tasks={tasks}
            milestones={milestoneOptions}
            canEdit={canEditTasks}
            onSelectTask={setSelectedTaskId}
            onQuickCreate={(status) => openQuickCreateTask(status ?? "todo")}
          />
        </TabsContent>

        <TabsContent value="board">
          <ProjectBoard
            organizationId={organizationId}
            workspaceSlug={workspaceSlug}
            tasks={tasks}
            canEdit={canEditTasks}
            onSelectTask={setSelectedTaskId}
            onQuickCreate={(status) => openQuickCreateTask(status)}
          />
        </TabsContent>

        <TabsContent value="milestones" className="space-y-6">
          <ProjectGanttTimeline
            projectStartDate={project.startDate}
            projectTargetDate={project.targetDate}
            milestones={milestones}
            tasks={tasks}
            onSelectTask={setSelectedTaskId}
          />
          <ProjectMilestonesView
            organizationId={organizationId}
            projectId={project.id}
            workspaceSlug={workspaceSlug}
            projectStartDate={project.startDate}
            projectTargetDate={project.targetDate}
            milestones={milestones}
            canManage={canManageMilestones}
          />
        </TabsContent>

        <TabsContent value="overview" className="space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Delivery progress</span>
                <CheckSquareIcon className="size-3.5" />
              </div>
              <p className="mt-2 text-sm font-semibold tabular">{taskStats.pct}% complete</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  style={{ width: `${taskStats.pct}%` }}
                  className="h-full rounded-full bg-brand transition-all"
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground tabular">
                {taskStats.done}/{taskStats.total} tasks
                {taskStats.blocked > 0 ? ` · ${taskStats.blocked} blocked` : ""}
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Timeline</span>
                <CalendarIcon className="size-3.5" />
              </div>
              <p className="mt-2 text-sm font-semibold tabular">
                {formatIsoDate(project.targetDate)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular">
                Start: {formatIsoDate(project.startDate)}
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Budget &amp; burn</span>
                <WalletIcon className="size-3.5" />
              </div>
              <p className="mt-2 text-sm font-semibold tabular">
                {!project.canManageProject
                  ? "Restricted"
                  : financialSummary
                    ? `${formatMoney(financialSummary.totalSpendCents, project.currency)} / ${formatMoney(project.budgetCents, project.currency)}`
                    : formatMoney(project.budgetCents, project.currency)}
              </p>
              {financialSummary && financialSummary.burnPercent !== null ? (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    style={{ width: `${Math.min(100, financialSummary.burnPercent)}%` }}
                    className={cn(
                      "h-full rounded-full transition-all",
                      financialSummary.burnPercent > 100
                        ? "bg-destructive"
                        : financialSummary.burnPercent >= 80
                          ? "bg-warning"
                          : "bg-brand",
                    )}
                  />
                </div>
              ) : null}
              <p className="mt-1.5 text-xs text-muted-foreground tabular">
                {financialSummary
                  ? `${formatDuration(financialSummary.totalMinutes)} logged · ${PROJECT_BILLING_META[project.billingModel].label}`
                  : PROJECT_BILLING_META[project.billingModel].label}
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Team</span>
                <UsersIcon className="size-3.5" />
              </div>
              <p className="mt-2 text-sm font-semibold tabular">
                {project.lead?.name ?? "Unassigned"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular">
                {project.members.length} assigned · {milestones.length} milestones
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border bg-card p-5 lg:col-span-1">
              <h2 className="text-sm font-semibold">Project brief</h2>
              {project.description ? (
                <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                  {project.description}
                </p>
              ) : (
                <p className="mt-2.5 text-xs text-muted-foreground">
                  No project brief written yet. Add scope and deliverables in Project Settings.
                </p>
              )}
            </section>

            <section className="rounded-xl border bg-card lg:col-span-2">
              <div className="flex items-center gap-2 border-b px-5 py-3.5">
                <ActivityIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Project activity</h2>
              </div>
              {activity.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                  No activity recorded yet.
                </div>
              ) : (
                <ul className="divide-y">
                  {activity.map((ev) => (
                    <li key={ev.id} className="flex items-start gap-3 px-5 py-3.5">
                      <Avatar className="mt-0.5 size-7 shrink-0">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(ev.actor?.name ?? "SY")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">
                          <span className="font-medium">{ev.actor?.name ?? "System"}</span>{" "}
                          <span className="text-muted-foreground">{ev.summary}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular">
                          {formatDateTime(ev.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="team">
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold">Assigned team</h2>
                <p className="text-xs text-muted-foreground">
                  Workspace members assigned to this project with delivery roles and optional
                  capacity allocation.
                </p>
              </div>
              {project.canManageMembers ? (
                <Button
                  size="sm"
                  disabled={unassignedMembers.length === 0}
                  onClick={() => {
                    setSelectedUserId(unassignedMembers[0]?.userId ?? "");
                    setSelectedRole("contributor");
                    setAllocationStr("");
                    setRateStr("");
                    setAddError(null);
                    setAddOpen(true);
                  }}
                >
                  <UserPlusIcon />
                  Add member
                </Button>
              ) : null}
            </div>

            {project.members.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                No members assigned to this project yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Member</TableHead>
                    <TableHead>Project role</TableHead>
                    <TableHead className="hidden sm:table-cell">Allocation</TableHead>
                    <TableHead className="hidden md:table-cell">Rate override</TableHead>
                    <TableHead className="w-12 text-right" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.members.map((member) => {
                    const isBusy = busyMemberId === member.id;
                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="size-8">
                              <AvatarFallback className="text-xs">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{member.name}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {member.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {project.canManageMembers ? (
                            <Select
                              value={member.role}
                              onValueChange={(v) =>
                                handleRoleChange(member, v as ProjectMemberRole)
                              }
                              disabled={isBusy}
                            >
                              <SelectTrigger className="h-8 w-36 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PROJECT_MEMBER_ROLE_VALUES.map((r) => (
                                  <SelectItem key={r} value={r}>
                                    {PROJECT_MEMBER_ROLE_META[r].label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="outline">
                              {PROJECT_MEMBER_ROLE_META[member.role].label}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground tabular sm:table-cell">
                          {member.allocationPercent !== null ? `${member.allocationPercent}%` : "—"}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground tabular md:table-cell">
                          {!project.canManageProject
                            ? "Restricted"
                            : member.hourlyRateCents !== null
                              ? `${formatMoney(member.hourlyRateCents, project.currency)}/hr`
                              : "Project default"}
                        </TableCell>
                        <TableCell className="text-right">
                          {project.canManageMembers ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={isBusy}
                              onClick={() => setMemberToRemove(member)}
                              aria-label={`Remove ${member.name}`}
                            >
                              {isBusy ? (
                                <Loader2Icon className="animate-spin" />
                              ) : (
                                <Trash2Icon className="text-muted-foreground hover:text-destructive" />
                              )}
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="settings">
          <div className="max-w-2xl space-y-4 rounded-xl border bg-card p-6">
            {!project.canManageProject ? (
              <div className="flex items-center gap-2.5 rounded-lg border bg-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
                <LockIcon className="size-3.5 shrink-0" />
                <span>Only workspace Owners, Admins, and Managers can edit project settings.</span>
              </div>
            ) : null}
            <ProjectForm
              organizationId={organizationId}
              workspaceSlug={workspaceSlug}
              workspaceCurrency={workspaceCurrency}
              currentUserId={currentUserId}
              clients={clients}
              workspaceMembers={workspaceMembers}
              initial={{
                id: project.id,
                name: project.name,
                key: project.key,
                description: project.description,
                clientId: project.client?.id ?? null,
                leadId: project.lead?.id ?? null,
                status: project.status,
                health: project.health,
                priority: project.priority,
                billingModel: project.billingModel,
                budgetCents: project.budgetCents,
                hourlyRateCents: project.hourlyRateCents,
                currency: project.currency,
                startDate: project.startDate,
                targetDate: project.targetDate,
              }}
              disabled={!project.canManageProject}
              onSuccess={() => router.refresh()}
            />
          </div>
        </TabsContent>
      </Tabs>

      {/* Task Detail Sheet */}
      <TaskDetailSheet
        task={selectedTask}
        allProjectTasks={tasks}
        organizationId={organizationId}
        workspaceSlug={workspaceSlug}
        assignees={assigneeOptions}
        milestones={milestoneOptions}
        canEdit={canEditTasks}
        canDelete={
          canDeleteTasks || project.canManageMembers || selectedTask?.reporter?.id === currentUserId
        }
        isExternalClient={!canEditTasks}
        onClose={() => setSelectedTaskId(null)}
      />

      {/* Create Task Dialog */}
      <CreateTaskDialog
        open={createTaskOpen}
        onOpenChange={setCreateTaskOpen}
        organizationId={organizationId}
        workspaceSlug={workspaceSlug}
        fixedProjectId={project.id}
        assignees={assigneeOptions}
        milestones={milestoneOptions}
        defaultStatus={createTaskStatus}
        onCreated={() => router.refresh()}
      />

      {/* Assign Project Member Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Assign member to {project.key}</DialogTitle>
            <DialogDescription>
              Choose a workspace member and define their role on this project.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddMember} className="space-y-4" noValidate>
            {addError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{addError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="pm-user">Workspace member</Label>
              <Select
                value={selectedUserId}
                onValueChange={setSelectedUserId}
                disabled={addPending}
              >
                <SelectTrigger id="pm-user" className="w-full">
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {unassignedMembers.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      {m.name} ({m.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pm-role">Project role</Label>
              <Select
                value={selectedRole}
                onValueChange={(v) => setSelectedRole(v as ProjectMemberRole)}
                disabled={addPending}
              >
                <SelectTrigger id="pm-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_MEMBER_ROLE_VALUES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {PROJECT_MEMBER_ROLE_META[r].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {PROJECT_MEMBER_ROLE_META[selectedRole].description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pm-alloc">Allocation % (optional)</Label>
                <Input
                  id="pm-alloc"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="50"
                  value={allocationStr}
                  onChange={(e) => setAllocationStr(e.target.value)}
                  disabled={addPending}
                />
              </div>
              {project.canManageProject && (
                <div className="space-y-1.5">
                  <Label htmlFor="pm-rate">Rate ({project.currency}/hr)</Label>
                  <Input
                    id="pm-rate"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Default"
                    value={rateStr}
                    onChange={(e) => setRateStr(e.target.value)}
                    disabled={addPending}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAddOpen(false)}
                disabled={addPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={addPending}>
                {addPending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
                Assign member
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove member confirmation */}
      <AlertDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {memberToRemove?.name} from project?</AlertDialogTitle>
            <AlertDialogDescription>
              They will remain in the workspace but will be unassigned from &ldquo;{project.name}
              &rdquo;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirmRemove}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
