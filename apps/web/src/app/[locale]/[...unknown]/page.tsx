import { notFound } from "next/navigation";

/** Addresses no other page answers to: they get the site's own 404, in their language. */
export default function UnknownPage() {
  notFound();
}
