import { onLight } from "@maq3ad/seatmap/core";
import type { StadiumPaths } from "../domain/plan";

/** The stadium from above, every block in the colour its seats have in the three-dimensional one. */
export function StadiumPlan({
  viewBox,
  shapes,
  label,
}: StadiumPaths & { label: string }) {
  return (
    <svg viewBox={viewBox} role="img" aria-label={label} className="h-auto w-full">
      <rect x="-52.5" y="-34" width="105" height="68" rx="2" className="fill-pitch" />
      <g fill="none" className="stroke-text" strokeWidth="0.6" opacity="0.55">
        <path d="M0-34v68" />
        <circle r="9.15" />
        <path d="M-52.5-20.2h16.5v40.4h-16.5M52.5-20.2H36v40.4h16.5" />
      </g>
      {shapes.map(({ category, color, d }) => (
        <path key={category} d={d} fill={onLight(color)} />
      ))}
    </svg>
  );
}
