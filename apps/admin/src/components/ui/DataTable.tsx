import type { ReactNode } from 'react'
import { useWide } from '../../lib/useMedia'

export type Column<T> = { key: string; head: string; cell: (row: T) => ReactNode; className?: string }

/**
 * A table on wide screens and a list on phones. The whole row opens the details through one
 * real button in its first cell, so the keyboard and screen readers get a single control.
 */
export function DataTable<T extends { id: string }>({
  label,
  rows,
  columns,
  open,
  openLabel,
  selected,
  phone,
  busy,
}: {
  label: string
  rows: T[]
  columns: Column<T>[]
  open?: (row: T) => void
  openLabel?: (row: T) => string
  selected?: string | null
  phone: (row: T) => ReactNode
  busy?: boolean
}) {
  const wide = useWide()
  const opener = (row: T) =>
    open && (
      <button
        type="button"
        aria-label={openLabel?.(row)}
        onClick={() => open(row)}
        className="absolute inset-0 rounded-lg -outline-offset-2"
      />
    )
  if (!wide) {
    return (
      <ul aria-label={label} aria-busy={busy} className={`divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface ${busy ? 'opacity-60' : ''}`}>
        {rows.map((row) => (
          <li key={row.id} className={`relative px-4 py-3 ${selected === row.id ? 'bg-accent-soft/40' : ''}`}>
            {phone(row)}
            {opener(row)}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table aria-label={label} aria-busy={busy} className={`w-full border-collapse text-start transition-opacity ${busy ? 'opacity-60' : ''}`}>
        <thead>
          <tr className="border-b border-line text-sm text-ink-2">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`px-4 py-2.5 font-medium whitespace-nowrap ${column.className?.includes('text-end') ? '' : 'text-start'} ${column.className ?? ''}`}>
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={`relative border-b border-line last:border-b-0 ${open ? 'hover:bg-raised' : ''} ${selected === row.id ? 'bg-accent-soft/40' : ''}`}
            >
              {columns.map((column, i) => (
                <td key={column.key} className={`px-4 py-3 align-middle ${column.className ?? ''}`}>
                  {column.cell(row)}
                  {i === 0 && opener(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
