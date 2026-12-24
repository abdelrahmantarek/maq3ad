/**
 * Goes to the first field a form marked as wrong, or to its message, and says whether it got there: a
 * list that is still loading takes no focus yet. A message about a group of controls carries
 * `data-problem` and takes the focus itself.
 */
export function showFirstProblem(form: ParentNode): boolean {
  const problem = form.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')
  if (problem) {
    if (problem.matches('[data-problem]')) problem.tabIndex = -1
    problem.focus({ preventScroll: true })
    // In the middle, so that its label and its message show with it.
    problem.scrollIntoView({ block: 'center' })
    return document.activeElement === problem
  }
  const refusal = form.querySelector('[role="alert"]')
  refusal?.scrollIntoView({ block: 'nearest' })
  return refusal !== null
}
