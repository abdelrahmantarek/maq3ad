/** A booking as it is told to somebody else: on a picture, and in words beside it. Never a phone number or a price. */
export type ShareContent = {
  /** What was booked. */
  title: string;
  rows: readonly { label: string; value: string; code?: boolean }[];
  /** Two badges over the title: who plays whom. */
  badges?: readonly [string, string];
  /** The code to show at the door. Who has the picture has the code. */
  entry?: { src: () => Promise<string>; code: string; hint: string };
  /** The public page of what was booked, from the root of the site. */
  path: string;
  /** Of the picture, without its ending. */
  file: string;
};

/** Words that stay on one line together, such as the name of a clock. */
export const unbroken = (text: string) => text.replaceAll(" ", "\u00a0");

/** The words for a message. A row of several lines starts on a line of its own. */
export function shareText({ title, rows, path }: ShareContent, origin: string): string {
  const told = rows.map(({ label, value }) => (value.includes("\n") ? `${label}:\n${value}` : `${label}: ${value}`));
  return [title, ...told, "", origin + path].join("\n");
}
