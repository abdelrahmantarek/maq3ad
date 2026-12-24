import type { Localized } from "@/i18n/config";

/** Whether something in `place` belongs on a list narrowed to `city`. A place whose city is not known always does. */
export const inCity = (place: Localized | undefined, city: Localized | null) => !city || !place || place.en === city.en;
