import { Fragment, type ReactNode } from 'react'

/** A sentence whose `{name}` places take elements, such as an amount with its sign. */
export function Filled({ text, values }: { text: string; values: Record<string, ReactNode> }) {
  return (
    // One element, so that a flex parent such as a button does not spread the pieces.
    <span>
      {text.split(/\{(\w+)\}/).map((part, i) => (
        <Fragment key={i}>{i % 2 === 0 ? part : values[part]}</Fragment>
      ))}
    </span>
  )
}
