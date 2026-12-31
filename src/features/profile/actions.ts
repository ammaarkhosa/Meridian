"use server";

import { revalidatePath } from "next/cache";

import { updateProfileSchema } from "@/lib/validations/workspace";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import { updateUserProfile } from "@/server/services/profile.service";
import { getSession } from "@/server/session";

export async function updateProfileAction(input: unknown): Promise<ActionResult<{ name: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update your profile.");
    }

    const parsed = updateProfileSchema.parse(input);
    guardAction(session.user.id, "updateProfile", parsed);
    const updated = await updateUserProfile(session.user.id, parsed);

    revalidatePath("/", "layout");
    return ok({ name: updated.name });
  } catch (error) {
    return toActionError(error);
  }
}
