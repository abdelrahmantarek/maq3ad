import type { ReactNode } from "react";

/** An entry of a <dl> of facts about a match: when, where, from when on. */
export function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="relative ps-7.5 text-start">
      <dt className="text-xs text-muted">
        <span className="absolute start-0 top-0.5 text-accent-text">{icon}</span>
        {label}
      </dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}
