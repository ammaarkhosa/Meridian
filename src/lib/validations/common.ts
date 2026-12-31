import { z } from "zod";

// PostgreSQL text cannot represent a NUL byte. Leave punctuation and Unicode
// intact so plain text, code samples, and international names round-trip.
export const textValue = z
  .string()
  .refine((value) => !value.includes("\0"), "Remove null characters");

export const recordIdSchema = z
  .string()
  .min(1, "Select a record")
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid record ID");

export const optionalRecordId = recordIdSchema.or(z.literal("")).nullish();
export const invitationTokenSchema = z.string().regex(/^[a-zA-Z0-9_-]{43}$/, "Invalid invitation");

export const calendarDate = z
  .string()
  .trim()
  .pipe(z.iso.date("Enter a valid date in YYYY-MM-DD format"))
  .refine((value) => !value.startsWith("0000"), "Enter a year after 0000");

export const optionalCalendarDate = calendarDate.or(z.literal(""));

export const websiteSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!/^https?:\/\/[^\s\\]+$/i.test(value) || /\p{Cc}/u.test(value)) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname && !url.username && !url.password);
    } catch {
      return false;
    }
  }, "Use a valid http:// or https:// website without credentials");
