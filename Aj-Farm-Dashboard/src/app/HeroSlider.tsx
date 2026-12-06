"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";

const AUTO_MS = 7000;

/**
 * Main-page hero carousel. Every slide is rendered on the server (search engines and no-JS
 * visitors get all of them; the track simply scrolls / swipes with CSS scroll-snap). This adds
 * arrows, labelled dots, keyboard keys and a gentle auto-advance that stops on hover, focus,
 * touch, a hidden tab, or "reduce motion".
 */
export function HeroSlider({ labels, children, label }: { labels: string[]; children: ReactNode; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const slides = Children.toArray(children);
  const n = slides.length;
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(false);       // hover / focus inside
  const [stopped, setStopped] = useState(false); // the visitor took over (swipe, dot, arrow)

  const go = (i: number) => {
    const t = track.current;
    if (!t) return;
    t.scrollTo({ left: ((i + n) % n) * t.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (hold || stopped) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => { if (document.visibilityState === "visible") go(active + 1); }, AUTO_MS);
    return () => clearTimeout(id);
  });

  const takeOver = (i: number) => { setStopped(true); go(i); };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="relative"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocusCapture={() => setHold(true)}
      onBlurCapture={() => setHold(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); takeOver(active + 1); }
        if (e.key === "ArrowLeft") { e.preventDefault(); takeOver(active - 1); }
      }}
    >
      <div
        ref={track}
        onScroll={(e) => { const t = e.currentTarget; setActive(Math.round(t.scrollLeft / t.clientWidth)); }}
        onPointerDown={() => setStopped(true)}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth"
      >
        {slides.map((s, i) => (
          <div
            key={i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${n}: ${labels[i] ?? ""}`}
            className="w-full shrink-0 snap-start snap-always"
          >
            {s}
          </div>
        ))}
      </div>

      {/* controls: arrows + labelled dots */}
      <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-2 px-3 sm:bottom-7 sm:gap-3 sm:px-4">
        <Arrow dir={-1} onClick={() => takeOver(active - 1)} />
        <div className="flex min-w-0 items-center gap-1 rounded-full bg-black/20 p-1 backdrop-blur-sm sm:gap-1.5 sm:p-1.5">
          {labels.map((l, i) => (
            <button
              key={l}
              type="button"
              onClick={() => takeOver(i)}
              aria-label={`Show slide ${i + 1}: ${l}`}
              aria-current={active === i}
              className={`h-7 shrink-0 rounded-full text-xs font-semibold transition ${
                active === i ? "bg-white px-3 text-[#14532d]" : "w-7 text-white/80 hover:bg-white/15 lg:w-auto lg:px-3"}`}
            >
              <span className={active === i ? "" : "hidden lg:inline"}>{l}</span>
              {active !== i && <span aria-hidden className="mx-auto block h-2 w-2 rounded-full bg-white/70 lg:hidden" />}
            </button>
          ))}
        </div>
        <Arrow dir={1} onClick={() => takeOver(active + 1)} />
      </div>
    </div>
  );
}

function Arrow({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 1 ? "Next slide" : "Previous slide"}
      className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 sm:size-10 text-white backdrop-blur-sm transition hover:bg-white/25"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={dir === 1 ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
      </svg>
    </button>
  );
}
