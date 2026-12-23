"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { safeReturnPath, withReturnPath } from "../domain/return-path";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { to: string };

/** A link between the sign-in pages that keeps the page to return to. */
export function ReturnLink({ to, ...rest }: Props) {
  const href = localePath(useLocale(), to);
  return (
    <Suspense fallback={<Link {...rest} href={href} />}>
      <LinkWithReturn {...rest} href={href} />
    </Suspense>
  );
}

function LinkWithReturn({ href, ...rest }: Omit<Props, "to"> & { href: string }) {
  return <Link {...rest} href={withReturnPath(href, useSearchParams().get("next"))} />;
}

/** Where this page was asked to send the visitor afterwards. Browser only. */
export function returnTarget(fallback: string): string {
  return safeReturnPath(new URLSearchParams(window.location.search).get("next"), fallback);
}
