/** Goes to the first field a form marked as wrong, or to its message: in a long form either can be out of sight. */
export function showFirstProblem(form: ParentNode) {
  const field = form.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (field) {
    field.focus({ preventScroll: true })
    // In the middle, so that its label and its message show with it.
    field.scrollIntoView({ block: 'center' })
  } else form.querySelector('[data-problem], [role="alert"]')?.scrollIntoView({ block: 'nearest' })
}
