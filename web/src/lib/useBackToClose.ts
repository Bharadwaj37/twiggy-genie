import { useEffect, useRef } from "react";

/**
 * Makes the phone/browser Back button close an overlay (modal, drawer, sheet)
 * instead of leaving the app. Uses one history entry per open overlay and
 * consumes it when the overlay is closed from the UI, so Back never needs to
 * be pressed twice.
 */
export function useBackToClose(open: boolean, onClose: () => void): void {
  const pushed = useRef(false);
  const popped = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      if (!pushed.current) return;
      popped.current = true;
      onClose();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [onClose]);

  useEffect(() => {
    if (open && !pushed.current) {
      window.history.pushState({ twiggyOverlay: true }, "");
      pushed.current = true;
      popped.current = false;
    } else if (!open && pushed.current) {
      pushed.current = false;
      if (popped.current) {
        popped.current = false;
      } else if (window.history.state?.twiggyOverlay) {
        window.history.back();
      }
    }
  }, [open]);
}
