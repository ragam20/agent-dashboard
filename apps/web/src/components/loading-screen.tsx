import { Dialog } from "@base-ui/react/dialog";
import { useLayoutEffect, useRef, useState } from "react";
import { env } from "@/config/env";

const pulseMs = 500;
const trace = "M2 23h53l9-21 12 36 9-15h53";

export function LoadingScreen({ active, message }: { active: boolean; message?: string }) {
  const [visible, setVisible] = useState(false);
  const startedAt = useRef<number | null>(null);

  // Finish the first pulse without delaying any requests.
  useLayoutEffect(() => {
    if (active) {
      startedAt.current = performance.now();
      setVisible(true);
      return;
    }
    if (startedAt.current === null) return;
    const remaining = pulseMs - (performance.now() - startedAt.current);
    const timer = window.setTimeout(() => setVisible(false), Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [active]);

  return (
    <Dialog.Root open={visible} disablePointerDismissal>
      <Dialog.Portal>
        <Dialog.Popup className={message ? "loading-screen is-refresh" : "loading-screen"}>
          <svg
            width="140"
            height="40"
            viewBox="0 0 140 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={trace} opacity="0.15" />
            <path
              d={trace}
              pathLength="1"
              className="loading-pulse"
              style={{ animationDuration: pulseMs + "ms" }}
            />
          </svg>
          <Dialog.Title>{env.VITE_APP_NAME}</Dialog.Title>
          <Dialog.Description role="status">{message ?? "Loading…"}</Dialog.Description>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
