import { revalidateTag } from "next/cache";
import { answerRevalidation } from "@/lib/revalidation";
import { site } from "@/lib/site";

/** Called by the API when staff change a pitch or a match (docs/web-ui.md, "Caching"). */
export function POST(request: Request): Promise<Response> {
  // Expired at once: the next visitor waits for the new page instead of seeing the old one.
  return answerRevalidation(request, site.REVALIDATE_SECRET, (tag) => revalidateTag(tag, { expire: 0 }));
}
