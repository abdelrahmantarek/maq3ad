/** A page about one thing the API knows by its slug: /ar/matches/x, /en/matches/x/seats, /ar/pitches/y. */
const detailPage = /^\/(ar|en)\/(matches|pitches)\/([^/]+)(?:\/seats)?\/?$/;
const slugShape = /^[a-z0-9-]{1,120}$/;

const answers = new Map<string, { missing: boolean; until: number }>();
const most = 1000;
/** A page that exists goes on existing; one that is missing may be created in the panel any moment. */
const keepFound = 60 * 60_000;
const keepMissing = 5_000;

/**
 * Whether the address names a match or pitch that does not exist. It has to be known before
 * the page starts: Next sends the prepared shell, and with it the status 200, before the page
 * can call notFound(). When the API cannot be asked the page decides, as it would without this.
 */
export async function isMissingPage(pathname: string): Promise<boolean> {
  const [, , kind, slug] = detailPage.exec(pathname) ?? [];
  if (!kind || !slug || process.env.NEXT_PUBLIC_API_MODE === "mock") return false;
  if (!slugShape.test(slug)) return true;
  const path = `/${kind}/${slug}`;
  const known = answers.get(path);
  if (known && known.until > Date.now()) return known.missing;
  try {
    const { status } = await fetch(`${process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5320"}/api/app/v1${path}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (status !== 200 && status !== 404) return false;
    const missing = status === 404;
    answers.delete(path);
    if (answers.size >= most) answers.delete(answers.keys().next().value!);
    answers.set(path, { missing, until: Date.now() + (missing ? keepMissing : keepFound) });
    return missing;
  } catch {
    return false;
  }
}
