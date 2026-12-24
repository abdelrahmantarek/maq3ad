import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/**
 * What a sign-in page says when there is no form to fill in, with the ways on. On a phone it is
 * a card on the paper; from tablets up the page is a white box already, so it has none of its own.
 */
export function AuthAnswer({
  title,
  live = false,
  children,
  action,
}: {
  title: string;
  /** Read out when it takes the form's place. */
  live?: boolean;
  /** One paragraph. */
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="arrive grid grid-cols-1 gap-4 text-center md:gap-5 md:border-0 md:p-0">
      <div role={live ? "status" : undefined} className="grid gap-1 md:gap-2">
        <h2 className="text-xl">{title}</h2>
        <p className="text-muted">{children}</p>
      </div>
      {action ? <div className="grid gap-2.5 md:gap-3">{action}</div> : null}
    </Card>
  );
}
