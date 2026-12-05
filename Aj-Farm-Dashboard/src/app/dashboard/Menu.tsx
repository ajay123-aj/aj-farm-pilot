"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Header dropdown (a <details>, so it also opens without JavaScript).
 *  - Phone: the panel spans the whole header bar (the bar must be `relative`), so it never runs off screen.
 *  - sm and up: the panel drops down under its button, aligned left or right.
 *  - Closes on a tap outside, Escape, or picking an item; opening one menu closes the others.
 */
export function Menu({
  label, button, children, align = "left", className = "", summaryClassName = "", width = "sm:w-64",
}: {
  label: string;
  button: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
  summaryClassName?: string;
  width?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = () => { el.open = false; };
    const onDown = (e: PointerEvent) => { if (el.open && !el.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) { close(); el.querySelector("summary")?.focus(); }
    };
    // A link or button inside was used: close (same-page links like #lights don't reload the page)
    // (not for controls marked data-keep-open, e.g. the theme switch, whose result you want to see)
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest("a, button") && !t.closest("summary, [data-keep-open]")) close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    el.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      el.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <details ref={ref} className={`group sm:relative ${className}`}>
      <summary
        aria-label={label}
        className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${summaryClassName}`}
      >
        {button}
      </summary>
      <div
        className={`card-shadow absolute inset-x-0 top-full z-30 mt-2 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-2 text-sm
          sm:inset-x-auto sm:max-h-[70vh] ${align === "right" ? "sm:right-0" : "sm:left-0"} ${width}`}
      >
        {children}
      </div>
    </details>
  );
}
