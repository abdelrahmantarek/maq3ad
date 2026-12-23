import { StadiumPlan } from "../components/StadiumPlan";
import { readPlan } from "./season";

/** Drawn once a day. A page is complete without it, so a failure only leaves it out. */
export async function Plan({ slug, label }: { slug: string; label: string }) {
  const stadium = await readPlan(slug);
  return stadium ? <StadiumPlan {...stadium} label={label} /> : null;
}
