"use client";

import { WifiOffIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

/**
 * Surfaces explicit offline / reconnect status for slow-3G and mobile TWA sessions
 * without disrupting layouts when online.
 */
export function NetworkStatusBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    function handleOffline() {
      setOffline(true);
      toast.warning("Connection lost. Changes cannot sync until you reconnect.");
    }
    function handleOnline() {
      setOffline(false);
      toast.success("Back online. Check any changes before retrying.");
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueMicrotask(() => setOffline(true));
    }

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 border-b border-warning/40 bg-card px-4 py-1.5 text-xs font-medium text-foreground backdrop-blur-md"
    >
      <WifiOffIcon className="size-3.5 shrink-0 text-warning" />
      <span>You’re offline. Reconnect before saving.</span>
    </div>
  );
}
