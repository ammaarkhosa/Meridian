"use client";

import { useRef, useState } from "react";

/** Lock immediately, including a second submit in the same render. */
export function useSubmission(onError: (message: string) => void) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);

  function begin() {
    if (locked.current) return false;
    if (!navigator.onLine) {
      onError("You’re offline. Reconnect and try again.");
      return false;
    }
    locked.current = true;
    setPending(true);
    return true;
  }

  function finish() {
    locked.current = false;
    setPending(false);
  }

  return { pending, begin, finish };
}
