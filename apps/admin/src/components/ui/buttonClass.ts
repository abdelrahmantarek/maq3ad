export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'dangerQuiet'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-hover font-semibold',
  secondary: 'border border-line-strong/70 bg-surface text-ink hover:bg-raised font-medium',
  quiet: 'text-ink-2 hover:bg-raised hover:text-ink font-medium',
  danger: 'bg-danger text-danger-ink hover:opacity-90 font-semibold',
  dangerQuiet: 'text-bad hover:bg-bad-soft font-medium',
}

export function buttonClass(variant: ButtonVariant = 'secondary', small = false): string {
  return `inline-flex items-center justify-center gap-2 rounded-lg text-center transition-colors disabled:opacity-50 ${
    small ? 'touch-area min-h-9 px-3 text-sm' : 'min-h-11 px-4'
  } ${variants[variant]}`
}
