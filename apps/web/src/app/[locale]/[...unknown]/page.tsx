import { notFound } from "next/navigation";

// Next reads the not-found file's name for the tab only when the page asks for one as well.
export { generateMetadata } from "../not-found";

/** Addresses no other page answers to: they get the site's own 404, in their language. */
export default function UnknownPage() {
  notFound();
}
