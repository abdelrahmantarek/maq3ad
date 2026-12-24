import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { ReturnLink } from "./ReturnLink";

/** The foot of a sign-in page: the page to go to instead, kept apart from the form above it. */
export function OtherWay({ question, to, children }: { question?: string; to: string; children: ReactNode }) {
  return (
    <div className="grid gap-2.5 border-t border-line pt-4 md:gap-3 md:pt-5">
      {question ? <p className="text-center text-sm text-muted">{question}</p> : null}
      <ReturnLink to={to} className={buttonClass("secondary", "lg")}>
        {children}
      </ReturnLink>
    </div>
  );
}
