/** Rows of green seats with one missing: the picture of the 404 and crash pages. */
export function EmptySeats({ missing = true }: { missing?: boolean }) {
  return (
    <svg viewBox="0 0 232 92" aria-hidden="true" focusable="false" className="mb-2 h-auto w-58 max-w-full">
      {[0, 1].map((row) =>
        [0, 1, 2, 3, 4].map((column) => {
          const gap = missing && row === 1 && column === 2;
          return (
            <path
              key={`${row}-${column}`}
              d="M0 14a10 10 0 0 1 10-10h20a10 10 0 0 1 10 10v18a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z"
              transform={`translate(${column * 46 + 4} ${row * 46})`}
              className={
                gap
                  ? "fill-accent-soft stroke-accent-bright [stroke-dasharray:6_5] [stroke-width:2]"
                  : row === 0
                    ? "fill-green-hover"
                    : "fill-green"
              }
            />
          );
        }),
      )}
    </svg>
  );
}
