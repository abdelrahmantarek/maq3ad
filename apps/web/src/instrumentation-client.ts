/**
 * The data of a page is always asked for again, never taken from the browser's own store unseen.
 *
 * Browsers could once keep a page for a day. Data kept from an earlier release does not fit the
 * code of a later one and stops the page. Pages say `no-cache` now (next.config.ts), but what a
 * browser put aside before that is still there: asked for like this, it is passed by.
 */
const load = window.fetch.bind(window);

window.fetch = (input, init) => {
  const address = input instanceof Request ? input.url : String(input);
  return load(input, address.includes("_rsc=") ? { ...init, cache: "no-cache" } : init);
};
