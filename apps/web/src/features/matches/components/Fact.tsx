import type { ReactNode } from "react";

/** An entry of a <dl> of facts about a match: when, where, from when on. */
export function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-start">
      <span className="mt-0.5 text-accent-text">{icon}</span>
      <div>
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="font-bold">{children}</dd>
      </div>
    </div>
  );
}
