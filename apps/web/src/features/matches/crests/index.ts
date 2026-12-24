import type { StaticImageData } from "next/image";
import coastCheetahs from "./coast-cheetahs.svg";
import duneTigers from "./dune-tigers.svg";
import harbourWaves from "./harbour-waves.svg";
import marsaStars from "./marsa-stars.svg";
import oasisFalcons from "./oasis-falcons.svg";
import plainEagles from "./plain-eagles.svg";
import plateauKnights from "./plateau-knights.svg";
import valleyLions from "./valley-lions.svg";

/** The badges of the clubs, by the slug of the team. A team without one gets a shield in its colours. */
export const crests: Partial<Record<string, StaticImageData>> = {
  "coast-cheetahs": coastCheetahs,
  "dune-tigers": duneTigers,
  "harbour-waves": harbourWaves,
  "marsa-stars": marsaStars,
  "oasis-falcons": oasisFalcons,
  "plain-eagles": plainEagles,
  "plateau-knights": plateauKnights,
  "valley-lions": valleyLions,
};
