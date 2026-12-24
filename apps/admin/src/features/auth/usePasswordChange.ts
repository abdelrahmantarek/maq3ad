import { useState } from 'react'
import { ApiError, isApiError } from '../../lib/api'
import { useAction } from '../../lib/useAction'
import { authApi } from './api'
import { isStrong } from './password'

export type PasswordProblem = 'weak_password' | 'same_password'

const isProblem = (code: string | undefined): code is PasswordProblem => code === 'weak_password' || code === 'same_password'

/** Replacing a password, shared by the account menu and the step that temporary passwords have to take. */
export function usePasswordChange(onDone: () => void) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [checked, setChecked] = useState(false)
  const change = useAction(async () => {
    await authApi.changePassword(current, next)
    return true
  })
  const error = change.busy ? null : change.error
  const refused = error instanceof ApiError ? error.fieldErrors.find((field) => field.field === 'newPassword')?.code : undefined
  const own: PasswordProblem | null = !isStrong(next) ? 'weak_password' : next === current ? 'same_password' : null
  const wrong = isApiError(error, 'invalid_credentials')
  const type = (set: (value: string) => void) => (value: string) => {
    set(value)
    if (error !== null) change.reset()
  }
  async function submit() {
    setChecked(true)
    if (!current || own) return
    if (await change.start()) onDone()
  }
  return {
    current,
    next,
    typeCurrent: type(setCurrent),
    typeNext: type(setNext),
    busy: change.busy,
    submit,
    missing: checked && !current,
    wrong,
    problem: checked && own ? own : isProblem(refused) ? refused : null,
    /** What neither field can explain. */
    failure: wrong || isProblem(refused) ? null : error,
  }
}
