import type { Localized, PitchSummary } from "../api/types";

/** The city a pitch is in, once the server says it. */
export const cityOf = (pitch: PitchSummary): Localized | undefined => pitch.facility.area.city;
