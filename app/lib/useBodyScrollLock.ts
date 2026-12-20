"use client";

import { useEffect } from "react";

let locks = 0;

/** Stops the page behind a modal from scrolling. Safe with several modals open at once. */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    locks += 1;
    if (locks === 1) document.body.classList.add("fv-scroll-locked");
    return () => {
      locks -= 1;
      if (locks === 0) document.body.classList.remove("fv-scroll-locked");
    };
  }, [active]);
}
