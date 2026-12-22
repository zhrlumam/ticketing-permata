"use client";

import { useEffect, useState } from "react";

const TYPE_INTERVAL_MS = 45;
const DELETE_INTERVAL_MS = 22;
const PAUSE_AFTER_TYPE_MS = 2200;
const PAUSE_AFTER_DELETE_MS = 500;
const START_DELAY_MS = 300;

/**
 * Judul hero dengan animasi mesin ketik (typewriter) yang berulang.
 * Menghormati preferensi prefers-reduced-motion: teks langsung tampil penuh.
 */
export function TypingHeadline({ text, className }) {
  const [displayed, setDisplayed] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mediaQuery.matches);
    update();
    mediaQuery.addEventListener?.("change", update);
    return () => mediaQuery.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    let cancelled = false;
    let timeoutId;
    let index = 0;
    let deleting = false;

    function tick() {
      if (cancelled) return;

      if (!deleting) {
        index += 1;
        setDisplayed(text.slice(0, index));
        if (index >= text.length) {
          deleting = true;
          timeoutId = setTimeout(tick, PAUSE_AFTER_TYPE_MS);
        } else {
          timeoutId = setTimeout(tick, TYPE_INTERVAL_MS);
        }
        return;
      }

      index -= 1;
      setDisplayed(text.slice(0, Math.max(0, index)));
      if (index <= 0) {
        deleting = false;
        timeoutId = setTimeout(tick, PAUSE_AFTER_DELETE_MS);
      } else {
        timeoutId = setTimeout(tick, DELETE_INTERVAL_MS);
      }
    }

    timeoutId = setTimeout(tick, START_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [text, reducedMotion]);

  return (
    <h1 className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="grid">
        <span className="invisible col-start-1 row-start-1">{text}</span>
        <span className="col-start-1 row-start-1">
          {reducedMotion ? text : displayed}
          {!reducedMotion ? (
            <span className="typing-caret ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.12em] rounded-full bg-primary align-baseline" />
          ) : null}
        </span>
      </span>
    </h1>
  );
}
