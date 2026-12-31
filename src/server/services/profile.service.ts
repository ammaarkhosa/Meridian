import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { user, userProfiles } from "@/db/schema";
import { type UpdateProfileInput } from "@/lib/validations/workspace";

export type UserProfileDetails = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  jobTitle: string | null;
  bio: string | null;
  timezone: string;
  createdAt: Date;
};

export async function getUserProfile(userId: string): Promise<UserProfileDetails | null> {
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      createdAt: user.createdAt,
      jobTitle: userProfiles.jobTitle,
      bio: userProfiles.bio,
      timezone: userProfiles.timezone,
    })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    jobTitle: row.jobTitle ?? null,
    bio: row.bio ?? null,
    timezone: row.timezone ?? "UTC",
    createdAt: row.createdAt,
  };
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<UserProfileDetails> {
  await db.transaction(async (tx) => {
    await tx.update(user).set({ name: input.name }).where(eq(user.id, userId));

    await tx
      .insert(userProfiles)
      .values({
        userId,
        jobTitle: input.jobTitle || null,
        bio: input.bio || null,
        timezone: input.timezone,
      })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: {
          jobTitle: input.jobTitle || null,
          bio: input.bio || null,
          timezone: input.timezone,
        },
      });
  });

  const updated = await getUserProfile(userId);
  if (!updated) {
    throw new Error("Profile not found after update.");
  }
  return updated;
}
