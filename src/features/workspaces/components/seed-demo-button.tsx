"use client";

import { SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { SuccessCheck, TextStateButton } from "@/components/motion/micro-interactions";
import { triggerPeakEndConfetti } from "@/components/motion/operational-craft";
import { seedDemoWorkspaceAction } from "@/features/workspaces/actions";

export function SeedDemoButton({
  organizationId,
  workspaceSlug,
}: {
  organizationId: string;
  workspaceSlug: string;
}) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSeed() {
    if (isPending || done) return;
    startTransition(async () => {
      try {
        const res = await seedDemoWorkspaceAction(organizationId, workspaceSlug);
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        setDone(true);
        triggerPeakEndConfetti();
        toast.success(
          `Loaded ${res.data.clientsCreated} clients, ${res.data.projectsCreated} projects, and ${res.data.tasksCreated} tasks`,
        );
        router.refresh();
      } catch {
        toast.error("Could not confirm the sample data. Refresh before trying again.");
      }
    });
  }

  return (
    <TextStateButton
      variant="outline"
      size="sm"
      state={isPending ? "pending" : done ? "success" : "idle"}
      idleLabel="Load sample data"
      pendingLabel="Loading samples…"
      successLabel="Workspace ready"
      idleIcon={<SparklesIcon className="size-3.5" />}
      successIcon={<SuccessCheck />}
      onClick={handleSeed}
    />
  );
}
