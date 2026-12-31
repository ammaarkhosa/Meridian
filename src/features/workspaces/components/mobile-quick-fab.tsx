"use client";

import { CheckSquareIcon, FolderKanbanIcon, PlusIcon, SearchIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { routes } from "@/config/site";

type MobileQuickFabProps = {
  workspaceSlug: string;
  canCreateProject: boolean;
  onOpenSearch: () => void;
};

/** Dock quick actions in the navigation so they cannot cover forms or table rows. */
export function MobileQuickFab({
  workspaceSlug,
  canCreateProject,
  onOpenSearch,
}: MobileQuickFabProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const actions = [
    ...(canCreateProject
      ? [
          {
            id: "new-project",
            label: "New project",
            icon: FolderKanbanIcon,
            onRun: () => {
              setOpen(false);
              router.push(`${routes.workspaceProjects(workspaceSlug)}?new=1`);
            },
          },
        ]
      : []),
    {
      id: "tasks",
      label: "Go to tasks",
      icon: CheckSquareIcon,
      onRun: () => {
        setOpen(false);
        router.push(routes.workspaceTasks(workspaceSlug));
      },
    },
    {
      id: "search",
      label: "Global search",
      icon: SearchIcon,
      onRun: () => {
        setOpen(false);
        onOpenSearch();
      },
    },
  ];

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label="Quick actions"
        className="group mx-auto inline-flex size-11 items-center justify-center rounded-xl bg-brand text-brand-foreground transition-colors"
      >
        <PlusIcon className="size-5 transition-transform ease-out-quint group-data-[state=open]:rotate-45" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" sideOffset={14} align="center" className="min-w-44">
        {actions.map((action) => (
          <DropdownMenuItem key={action.id} className="min-h-11" onSelect={action.onRun}>
            <action.icon />
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
