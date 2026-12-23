import { Fragment, type ReactNode } from "react";
import { splitTemplate } from "@/lib/text";

/**
 * A translated sentence with components in its placeholders:
 * <RichText text={t.privacy} values={{ privacy: <Link …>…</Link> }} />
 */
export function RichText({ text, values }: { text: string; values: Record<string, ReactNode> }) {
  return splitTemplate(text).map((part, index) => (
    <Fragment key={index}>{"text" in part ? part.text : (values[part.slot] ?? `{${part.slot}}`)}</Fragment>
  ));
}
