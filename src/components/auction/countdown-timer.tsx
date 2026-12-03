"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { differenceInSeconds } from "date-fns";

interface CountdownTimerProps {
  endTime: string;
  onEnd?: () => void;
  variant?: "compact" | "detailed" | "inline";
  size?: "sm" | "md" | "lg";
}

export function CountdownTimer({
  endTime,
  onEnd,
  variant = "compact",
  size = "sm",
}: CountdownTimerProps) {
  // The first render must be deterministic: the server and the client hydrate
  // at different instants, so a value derived from `new Date()` would differ
  // by a second and trigger a hydration mismatch. Render a placeholder until
  // the component has mounted, then switch to the live clock.
  // `useSyncExternalStore` gives `false` during SSR/hydration and `true` once
  // the client is live, without a setState-in-effect render cascade.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [timeLeft, setTimeLeft] = useState(() => {
    const diff = differenceInSeconds(new Date(endTime), new Date());
    return Math.max(0, diff);
  });

  // Keep the latest callback without making it an effect dependency (the
  // parent often passes an inline function, which would restart the interval
  // on every render).
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  // Only fire `onEnd` on a live transition to zero, never when the timer
  // mounts already expired (that would reload an ended page in a loop).
  const hadTimeRef = useRef(timeLeft > 0);

  useEffect(() => {
    if (!mounted) return;

    const tick = () => {
      const diff = differenceInSeconds(new Date(endTime), new Date());

      if (diff <= 0) {
        setTimeLeft(0);
        if (hadTimeRef.current) {
          hadTimeRef.current = false;
          onEndRef.current?.();
        }
        return false;
      }

      hadTimeRef.current = true;
      setTimeLeft(diff);
      return true;
    };

    if (!tick()) return;

    const timer = setInterval(() => {
      if (!tick()) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [endTime, mounted]);

  // Stable placeholder for SSR and the first client render.
  if (!mounted) {
    return (
      <span className="font-mono text-xs tabular-nums font-bold text-muted-foreground">
        --:--:--
      </span>
    );
  }

  if (timeLeft <= 0) {
    return <span className="text-xs font-bold text-red-600">ENDED</span>;
  }

  const days = Math.floor(timeLeft / 86400);
  const hours = Math.floor((timeLeft % 86400) / 3600);
  const minutes = Math.floor((timeLeft % 3600) / 60);
  const seconds = timeLeft % 60;

  if (variant === "detailed") {
    return (
      <div className="flex items-center gap-3">
        {[
          { value: String(days).padStart(2, "0"), label: "Days" },
          { value: String(hours).padStart(2, "0"), label: "Hours" },
          { value: String(minutes).padStart(2, "0"), label: "Min" },
          { value: String(seconds).padStart(2, "0"), label: "Sec" },
        ].map((item, i) => (
          <div key={i} className="text-center">
            <div className="rounded-lg px-3 py-2 font-mono text-2xl font-bold tabular-nums bg-secondary text-foreground">
              {item.value}
            </div>
            <div className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {item.label}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <span className="font-mono text-sm font-bold tabular-nums text-foreground">
        {days > 0 && `${days}d `}
        {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:
        {String(seconds).padStart(2, "0")}
      </span>
    );
  }

  // Compact variant (default for cards)
  return (
    <div
      className={`font-mono tabular-nums font-bold ${
        size === "lg" ? "text-lg" : size === "md" ? "text-sm" : "text-xs"
      } text-muted-foreground`}
    >
      {days > 0 && <span>{days}d </span>}
      {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:
      {String(seconds).padStart(2, "0")}
    </div>
  );
}
