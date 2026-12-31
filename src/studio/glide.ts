/** How a page moves by itself: gently, or at once for whoever has asked for less motion. */
export const glide = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
