import type { ReactNode } from "react";
import { Page } from "@/components/ui/page";
import { Ticket, TicketCut } from "@/components/ui/ticket";
import { EmptySeats } from "./empty-seats";

type Props = {
  title: string;
  text: string;
  /** Read out at once: it took the place of the page the visitor was on. */
  alert?: boolean;
  /** One seat is gone from the picture. */
  missing?: boolean;
  /** The buttons. */
  children: ReactNode;
};

/** A page with nothing to show. */
export function DeadEnd(props: Props) {
  return (
    <Page className="grid grid-cols-1 content-center justify-items-center">
      <DeadEndTicket {...props} />
    </Page>
  );
}

/** What happened, and on the ticket's stub the ways on. */
export function DeadEndTicket({ title, text, alert = false, missing = false, children }: Props) {
  return (
    <Ticket className="w-full max-w-narrow text-center">
      <div className="grid justify-items-center gap-4 px-4 pt-6 pb-5 md:gap-6 md:px-10 md:pt-12 md:pb-9">
        <EmptySeats missing={missing} />
        <div role={alert ? "alert" : undefined} className="grid gap-1.5 md:gap-3">
          <h1 className="text-3xl">{title}</h1>
          <p className="text-muted">{text}</p>
        </div>
      </div>
      <TicketCut />
      <div className="flex flex-wrap justify-center gap-2.5 px-4 py-4 md:gap-3 md:px-5 md:pt-5 md:pb-6">{children}</div>
    </Ticket>
  );
}
