import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { Card } from "./card";
import { Skeleton } from "./skeleton";

/**
 * A card in the shape of a ticket: what it is for, a line to tear along, and the stub with the
 * price or the button. Give its parts their own padding, and leave it unclipped: the two bites
 * at the ends of the line lie over its border. Inside a white surface set
 * `[--mq-behind:var(--mq-surface)]` on what holds it.
 */
export function Ticket({ className, ...rest }: Omit<ComponentProps<typeof Card>, "padded">) {
  return <Card {...rest} padded={false} className={cx("relative flex flex-col", className)} />;
}

/** The green strip along the top: what kind of ticket this is, and a fact at its other end. */
export function TicketHeader({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div
      {...rest}
      className={cx(
        // One pixel wider than the card on three sides: the strip is the ticket's own edge there.
        "on-green -mx-px -mt-px flex min-h-8 flex-wrap items-center justify-between gap-x-4 rounded-t-card px-3.5 py-1 text-sm font-bold md:min-h-9 md:px-5 md:py-1.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

const beside = {
  sm: "sm:cut-y",
  md: "md:cut-y",
  lg: "lg:cut-y",
};

/**
 * The line to tear along, between two parts of a <Ticket> or a <CardLink>. It lies across the
 * card; from the given width up it stands, for a ticket whose stub is at its side.
 */
export function TicketCut({ from, className }: { from?: keyof typeof beside; className?: string }) {
  return <div aria-hidden="true" className={cx("cut-x", from && beside[from], className)} />;
}

/** A ticket whose content is on its way. Put it in a <LoadingRegion>, at the height the real one will have. */
export function TicketSkeleton({ picture = false, className }: { picture?: boolean; className?: string }) {
  return (
    <Ticket className={className}>
      {picture ? <Skeleton className="-mx-px -mt-px aspect-[21/10] rounded-t-card rounded-b-none" /> : null}
      <div className="grid flex-1 content-start gap-3 p-3.5 md:p-4">
        <Skeleton className="h-6 w-3/5" />
        <Skeleton className="h-5 w-4/5" />
      </div>
      <TicketCut />
      <div className="p-3.5 md:p-4">
        <Skeleton className="h-6 w-2/5" />
      </div>
    </Ticket>
  );
}
