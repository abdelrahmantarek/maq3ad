import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { Card } from "./card";
import { Skeleton } from "./skeleton";

/**
 * A card in parts: what it is for, a dashed line, and the stub with the price or the button. Give
 * its parts their own padding.
 */
export function Ticket({ className, ...rest }: Omit<ComponentProps<typeof Card>, "padded">) {
  return <Card {...rest} padded={false} className={cx("relative flex flex-col", className)} />;
}

const beside = {
  sm: "sm:cut-y",
  md: "md:cut-y",
  lg: "lg:cut-y",
};

/**
 * The dashed line between two parts of a <Ticket> or a <CardLink>. It lies across the card; from
 * the given width up it stands, for a card whose stub is at its side.
 */
export function TicketCut({ from, className }: { from?: keyof typeof beside; className?: string }) {
  return <div aria-hidden="true" className={cx("cut-x", from && beside[from], className)} />;
}

/** A ticket whose content is on its way. Put it in a <LoadingRegion>, at the height the real one will have. */
export function TicketSkeleton({ picture = false, className }: { picture?: boolean; className?: string }) {
  return (
    <Ticket className={cx("overflow-clip", className)}>
      {picture ? <Skeleton className="h-36 rounded-none md:h-42" /> : null}
      <div className="grid flex-1 content-start gap-3 p-3.5 md:p-5">
        <Skeleton className="h-6 w-3/5" />
        <Skeleton turn={1} className="h-5 w-4/5" />
      </div>
      <TicketCut />
      <div className="p-3.5 md:px-5 md:py-4">
        <Skeleton turn={2} className="h-6 w-2/5" />
      </div>
    </Ticket>
  );
}
