const back = "M9 17.5V8.5A5.5 5.5 0 0 1 14.5 3h3A5.5 5.5 0 0 1 23 8.5v9z";
const frame = "M3.5 14.5a2 2 0 0 1 4 0V19h17v-4.5a2 2 0 0 1 4 0v8a3.5 3.5 0 0 1-3.5 3.5H7a3.5 3.5 0 0 1-3.5-3.5z";

/** A row of the site's own seats with one missing: the picture of the 404 and crash pages. */
export function EmptySeats({ missing = true }: { missing?: boolean }) {
  return (
    <svg viewBox="0 0 168 30" aria-hidden="true" focusable="false" className="h-auto w-44 max-w-full md:w-64">
      {[0, 1, 2, 3, 4].map((place) => (
        <g key={place} transform={`translate(${place * 34})`}>
          {missing && place === 2 ? (
            <path
              d={`${back}${frame}`}
              className="fill-accent-soft stroke-accent-bright [stroke-dasharray:2.5_2] [stroke-width:1]"
            />
          ) : (
            <>
              <path d={back} className="fill-green-hover" />
              <path d={frame} className="fill-green" />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}
