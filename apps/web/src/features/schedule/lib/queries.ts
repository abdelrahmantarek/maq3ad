"use client";

import { useSession } from "@/lib/session";
import { scheduleApi, type CalendarFeed, type NextItem, type PendingItems, type ScheduleItem, type SchedulePage } from "../api";
import { addDays } from "../domain/dates";
import { settleCancelled } from "./never-confirmed";
import { useResource, type Resource } from "./resource";

const RANGE_PAGES = 5;

/** Key of one of the visitor's resources, or `null` while there is no session to ask with. */
function useKey(name: string | null): string | null {
  const { user } = useSession();
  return user && name !== null ? `${user.id}:${name}` : null;
}

export function usePending(): Resource<PendingItems> {
  return useResource(useKey("pending"), () => scheduleApi.pending());
}

export function useNextItem(): Resource<NextItem> {
  return useResource(useKey("next"), () => scheduleApi.next());
}

export function useFeed(): Resource<CalendarFeed> {
  return useResource(useKey("feed"), () => scheduleApi.feed());
}

async function loadPages(count: number, load: (page: number) => Promise<SchedulePage>): Promise<SchedulePage> {
  const pages = await Promise.all(Array.from({ length: count }, (_, index) => load(index + 1)));
  const last = pages.at(-1) as SchedulePage;
  const seen = new Set<string>();
  const items = pages
    .flatMap((page) => page.items)
    .filter((item) => !seen.has(item.id) && Boolean(seen.add(item.id)));
  return { ...last, items: await settleCancelled(items) };
}

/** The first `count` pages of a scope, as one list ("show more" adds a page). */
export function useScopePages(scope: "upcoming" | "past", count: number, pageSize: number): Resource<SchedulePage> {
  const key = useKey(`${scope}:${pageSize}:${count}`);
  const shorter = useKey(`${scope}:${pageSize}:${count - 1}`);
  return useResource(
    key,
    () => loadPages(count, (page) => scheduleApi.list({ scope, page, pageSize })),
    shorter ?? undefined,
  );
}

/**
 * Every item that starts between two days. A day more is asked for on both sides, so an
 * item is never missed over the hours between the server's day and the place's day; the
 * caller groups by the place's day anyway.
 */
export function useRange(from: string | null, to: string | null): Resource<ScheduleItem[]> {
  const name = from && to ? `range:${from}:${to}` : null;
  return useResource(useKey(name), async () => {
    const query = { from: addDays(from ?? "", -1), to: addDays(to ?? "", 1), scope: "all", pageSize: 100 } as const;
    const first = await scheduleApi.list({ ...query, page: 1 });
    const pages = Math.min(RANGE_PAGES, Math.ceil(first.total / first.pageSize));
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pages - 1) }, (_, index) => scheduleApi.list({ ...query, page: index + 2 })),
    );
    return settleCancelled([first, ...rest].flatMap((page) => page.items));
  });
}

/** From a day onwards, a page at a time. */
export function useFrom(from: string | null, count: number, pageSize: number): Resource<SchedulePage> {
  const key = useKey(from ? `from:${from}:${pageSize}:${count}` : null);
  const shorter = useKey(from ? `from:${from}:${pageSize}:${count - 1}` : null);
  return useResource(
    key,
    () => loadPages(count, (page) => scheduleApi.list({ from: from ?? undefined, scope: "all", page, pageSize })),
    shorter ?? undefined,
  );
}
