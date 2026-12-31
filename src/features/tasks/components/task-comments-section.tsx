"use client";

import {
  GlobeIcon,
  Loader2Icon,
  LockIcon,
  MessageSquareIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { type TaskCommentVisibility } from "@/db/schema/tasks";
import {
  createTaskCommentAction,
  deleteTaskCommentAction,
  listTaskCommentsAction,
} from "@/features/tasks/actions";
import { formatDateTime, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type TaskCommentItem } from "@/server/services/comment.service";

type TaskCommentsSectionProps = {
  organizationId: string;
  workspaceSlug: string;
  taskId: string;
  isExternalClient?: boolean;
};

export function TaskCommentsSection({
  organizationId,
  workspaceSlug,
  taskId,
  isExternalClient = false,
}: TaskCommentsSectionProps) {
  const [comments, setComments] = useState<TaskCommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<TaskCommentVisibility>(
    isExternalClient ? "client_shared" : "internal",
  );
  const [posting, setPosting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listTaskCommentsAction(organizationId, taskId).then((res) => {
      if (!active) return;
      if (res.ok) setComments(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [organizationId, taskId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;

    setPosting(true);
    try {
      const res = await createTaskCommentAction(
        {
          organizationId,
          taskId,
          body: trimmed,
          visibility: isExternalClient ? "client_shared" : visibility,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      setComments((prev) => [...prev, res.data]);
      setBody("");
      toast.success(
        res.data.visibility === "internal" ? "Internal note added" : "Shared comment posted",
      );
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    setDeletingId(commentId);
    try {
      const res = await deleteTaskCommentAction({ organizationId, commentId }, workspaceSlug);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      toast.success("Comment deleted");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <MessageSquareIcon className="size-3.5 text-muted-foreground" />
          Discussion
          <span className="font-mono text-[11px] font-normal text-muted-foreground tabular">
            ({comments.length})
          </span>
        </span>
      </div>

      {loading ? (
        <p className="py-3 text-xs text-muted-foreground">Loading comments...</p>
      ) : comments.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
          No comments yet. Start an internal note or client-shared thread below.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className={cn(
                "rounded-lg border p-3 text-xs",
                comment.visibility === "internal" ? "border-warning/30 bg-warning/5" : "bg-card",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar className="size-5 shrink-0">
                    <AvatarFallback className="text-[9px]">
                      {getInitials(comment.authorName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium text-foreground">{comment.authorName}</span>
                  <Badge variant="outline" className="h-4 gap-1 px-1.5 text-[9px] font-normal">
                    {comment.visibility === "internal" ? (
                      <>
                        <LockIcon className="size-2.5" />
                        Internal
                      </>
                    ) : (
                      <>
                        <GlobeIcon className="size-2.5" />
                        Shared
                      </>
                    )}
                  </Badge>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground tabular">
                    {formatDateTime(comment.createdAt)}
                  </span>
                  {comment.canDelete ? (
                    <button
                      type="button"
                      disabled={deletingId === comment.id}
                      onClick={() => handleDelete(comment.id)}
                      className="text-muted-foreground hover:text-destructive disabled:opacity-50"
                      aria-label="Delete comment"
                    >
                      <Trash2Icon className="size-3" />
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="mt-2 leading-relaxed whitespace-pre-wrap text-foreground">
                {comment.body}
              </p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <Textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            visibility === "internal"
              ? "Write an internal team note (hidden from external clients)..."
              : "Write a shared update visible to assigned project stakeholders..."
          }
          disabled={posting}
          className="text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!isExternalClient ? (
            <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => setVisibility("internal")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  visibility === "internal"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LockIcon className="size-3" />
                Internal note
              </button>
              <button
                type="button"
                onClick={() => setVisibility("client_shared")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  visibility === "client_shared"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <GlobeIcon className="size-3" />
                Client-shared
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-muted-foreground">Shared reply</span>
          )}

          <Button type="submit" size="sm" disabled={posting || !body.trim()}>
            {posting ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
            Post
          </Button>
        </div>
      </form>
    </div>
  );
}
