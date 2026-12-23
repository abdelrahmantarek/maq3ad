import { localeCookie } from "./routes";

const oneYear = 60 * 60 * 24 * 365;

/**
 * Runs as soon as the header is on screen, before the application does: a press on the
 * language link then already opens this very page, filters included, in the other language,
 * and is remembered. The link alone cannot do it, because a prerendered page does not know its
 * filters, nor always its own address.
 */
export const languageScript = `(() => {
  const turn = (event) => {
    const link = event.target instanceof Element && event.target.closest("a[data-language]");
    if (!link) return;
    const to = link.hreflang;
    link.href = location.pathname.replace(/^\\/[a-z]{2}(?=\\/|$)/, "/" + to) + location.search + location.hash;
    if (event.type === "click") document.cookie = "${localeCookie}=" + to + "; path=/; max-age=${oneYear}; samesite=lax";
  };
  addEventListener("pointerdown", turn, true);
  addEventListener("click", turn, true);
})()`;
