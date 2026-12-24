const key = "mq-reloaded-at";
const pauseMs = 60_000;

/** Whether a page that failed may load itself again: once, and then not for a minute. */
export function mayReload(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(key) ?? 0);
    return !(now - last < pauseMs);
  } catch {
    // Without a place to remember it, it could go round for ever.
    return false;
  }
}

/** A whole new page from the server, which also brings the code of the newest release. */
export function reloadPage(now = Date.now()): void {
  try {
    sessionStorage.setItem(key, String(now));
  } catch {
    // The visitor pressed the button; nothing has to be remembered for that.
  }
  window.location.reload();
}
