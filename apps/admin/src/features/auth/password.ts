/** The server's rule for staff passwords, checked here only to answer sooner. */
export const isStrong = (password: string): boolean =>
  password.length >= 8 && password.length <= 128 && /\p{L}/u.test(password) && /\p{N}/u.test(password)
