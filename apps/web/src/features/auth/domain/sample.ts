const letters = "abcdefghjkmnpqrstuvwxyz";
const digits = "23456789";

function pickFrom(alphabet: string, count: number): string {
  const values = crypto.getRandomValues(new Uint32Array(count));
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

/** A made-up sign-in for the demo: an address nobody can own and a password nobody uses. */
export function sampleCredentials(): { email: string; password: string } {
  return {
    email: `visitor-${pickFrom(letters + digits, 8)}@example.com`,
    password: `${pickFrom(letters, 8)}-${pickFrom(digits, 4)}`,
  };
}
