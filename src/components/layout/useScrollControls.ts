"use client";
import { useEffect } from "react";
import "./scroll-controls.css";

// The AI button is portalled to body, outside the page that owns the scroll.
export function useScrollControls(screen: string, paused = false) {
  useEffect(() => {
    if (paused) return;
    const body = document.body;
    const mobile = matchMedia("(max-width: 760px), (pointer: coarse)");
    let anchor = Math.max(0, window.scrollY);
    function reveal() {
      body.removeAttribute("data-scroll-controls-hidden");
      anchor = Math.max(0, window.scrollY);
    }
    function onScroll() {
      if (!mobile.matches) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, max));
      if (y <= 0) {
        reveal();
      } else if (body.hasAttribute("data-scroll-controls-hidden")) {
        anchor = Math.max(anchor, y);
        if (anchor - y >= 6) reveal();
      } else {
        anchor = Math.min(anchor, y);
        if (y - anchor >= 12) {
          body.setAttribute("data-scroll-controls-hidden", "");
          anchor = y;
        }
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Tab") reveal();
    }
    mobile.addEventListener("change", reveal);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey, true);
    return () => {
      reveal();
      mobile.removeEventListener("change", reveal);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [screen, paused]);
}
