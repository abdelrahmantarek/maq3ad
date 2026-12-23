import { cx } from "@/lib/cx";

/**
 * A placeholder of the size the content will have (set it with classes: "h-5 w-40").
 * Decorative; the region that is loading says so itself with <LoadingRegion>.
 */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("skeleton block rounded-xs", className)} />;
}

/** Wraps skeletons and tells a screen reader, once, that the part is loading. */
export function LoadingRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
