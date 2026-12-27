"use client";

import { useEffect } from "react";

let locks = 0;
let savedPadding = "";

/**
 * Stops the page behind a modal from scrolling. Safe with several modals open at once.
 * Hiding the page scrollbar would make the page wider and every card jump, so the width the bar took is kept as padding.
 */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    locks += 1;
    if (locks === 1) {
      const bar = window.innerWidth - document.documentElement.clientWidth;
      savedPadding = document.body.style.paddingRight;
      if (bar > 0) document.body.style.paddingRight = `${bar}px`;
      document.body.classList.add("fv-scroll-locked");
    }
    return () => {
      locks -= 1;
      if (locks === 0) {
        document.body.classList.remove("fv-scroll-locked");
        document.body.style.paddingRight = savedPadding;
      }
    };
  }, [active]);
}
