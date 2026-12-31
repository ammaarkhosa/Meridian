import "server-only";

import { randomBytes } from "node:crypto";

export type IdPrefix =
  | "org"
  | "mem"
  | "inv"
  | "act"
  | "cli"
  | "prj"
  | "pmm"
  | "tsk"
  | "mls"
  | "dep"
  | "tim"
  | "exp"
  | "doc"
  | "ver"
  | "apr"
  | "ntf"
  | "aut"
  | "run"
  | "ins"
  | "cmt";

/** Generates a compact, URL-safe, collision-resistant prefixed identifier. */
export function createId(prefix: IdPrefix): string {
  return `${prefix}_${randomBytes(12).toString("base64url")}`;
}

/** Generates a high-entropy 256-bit URL-safe token (e.g. invitation links). */
export function createSecureToken(): string {
  return randomBytes(32).toString("base64url");
}
