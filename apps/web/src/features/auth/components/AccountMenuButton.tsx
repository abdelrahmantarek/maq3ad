"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LanguageSwitch } from "@/components/shell/language-switch";
import { useErrorText } from "@/components/ui/error-state";
import { BookingsIcon, CalendarIcon, ChevronDownIcon, LogOutIcon, UserIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import type { Dictionary } from "@/i18n";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession, type User } from "@/lib/session";
import { withReturnPath } from "../domain/return-path";
import { forgetDrafts } from "../lib/forget-visitor";
import { signOut } from "../lib/sign-out";

type Words = Dictionary["auth"]["menu"];

const row =
  "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-start text-sm font-bold press hover:bg-accent-soft";

/**
 * Who is here, in the header. The button has one size in every state, so nothing beside it
 * moves when the session answer arrives.
 */
export function AccountMenuButton({ t }: { t: Words }) {
  const { status, user } = useSession();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Signed out in another tab, or the session ran out: this tab forgets what was typed in it too.
  const nobody = status === "ready" && user === null;
  useEffect(() => {
    if (nobody) forgetDrafts();
  }, [nobody]);

  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const member = user?.kind === "member" ? user : null;
  /** Known to have no account here: the button says "log in" and is what to do next. */
  const visitor = status !== "loading" && !member;
  const label = member ? (member.name ?? member.email ?? t.account) : t.login;
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(event) => {
        // Tabbing past the last link closes the menu; a press inside it has no new focus.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={`${t.label}: ${label}`}
        onClick={() => setOpen(!open)}
        className={cx(
          "relative flex size-10 items-center justify-center gap-2 rounded-full text-sm font-bold press after:absolute after:-inset-y-0.5 after:-start-1 after:end-0",
          "md:size-11 md:after:hidden @min-[62rem]:w-38 @min-[62rem]:px-3.5 @min-[74rem]:w-46",
          visitor && "@min-[62rem]:action @min-[62rem]:border-transparent @min-[62rem]:shadow-action",
          "border border-line bg-surface text-green shadow-raised hover:border-line-strong",
          member && "@min-[62rem]:justify-start",
          open && "bg-accent-soft",
        )}
      >
        <span className="relative">
          <UserIcon />
          {member ? (
            <span className="absolute -end-0.5 -bottom-0.5 size-2 rounded-full bg-accent-bright ring-2 ring-surface" />
          ) : null}
        </span>
        <span className={cx("hidden min-w-0 truncate text-start @min-[62rem]:block", !visitor && "flex-1")}>
          {status === "loading" && !user ? <Skeleton className="h-3.5 w-16" /> : label}
        </span>
        {visitor ? null : <ChevronDownIcon className="hidden size-4 text-muted @min-[62rem]:block" />}
      </button>
      {open ? (
        <div
          id="account-menu"
          // Any choice in it closes it: the header stays while the page under it changes.
          onClick={() => setOpen(false)}
          className="open-menu absolute end-0 top-full z-10 mt-2 grid w-72 max-w-[calc(100vw-2rem)] gap-0.5 rounded-card border border-line bg-surface p-2 shadow-overlay"
        >
          {member ? <MemberLinks t={t} user={member} /> : <VisitorLinks t={t} guest={user !== null} />}
          {/* From tablets up it stands in the header itself. */}
          <LanguageSwitch className={cx(row, "border-t border-line-soft md:hidden [&>svg]:text-muted")} />
          <LegalLinks />
        </div>
      ) : null}
    </div>
  );
}

function MenuLink({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className={row}>
      <span className="text-accent-text">{icon}</span>
      {children}
    </Link>
  );
}

const legal = ["terms", "privacy", "cancellation", "cookies", "contact"] as const;

/** What the footer holds on wider screens: a phone's pages end without one. */
function LegalLinks() {
  const t = useMessages("common").footer;
  const locale = useLocale();
  return (
    <ul aria-label={t.legal} className="grid grid-cols-2 border-t border-line-soft px-1 pt-1 md:hidden">
      {legal.map((name) => (
        <li key={name}>
          <Link href={localePath(locale, `/${name}`)} className="flex min-h-11 items-center px-2 text-xs text-muted press">
            {t[name]}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function VisitorLinks({ t, guest }: { t: Words; guest: boolean }) {
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <>
      {guest ? (
        <p className="px-3 py-2">
          <span className="block text-sm font-bold">{t.guest}</span>
          <span className="block text-xs text-muted">{t.guestHint}</span>
        </p>
      ) : null}
      <MenuLink href={withReturnPath(localePath(locale, "/login"), pathname)} icon={<UserIcon />}>
        {t.login}
      </MenuLink>
      <MenuLink href={withReturnPath(localePath(locale, "/register"), pathname)} icon={<UserIcon />}>
        {t.register}
      </MenuLink>
      {guest ? (
        <MenuLink href={localePath(locale, "/account")} icon={<UserIcon />}>
          {t.account}
        </MenuLink>
      ) : null}
    </>
  );
}

function MemberLinks({ t, user }: { t: Words; user: User }) {
  const locale = useLocale();
  const router = useRouter();
  const errorText = useErrorText();

  async function leave() {
    try {
      await signOut();
      toast({ message: t.loggedOut, tone: "success" });
      router.push(localePath(locale));
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
  }

  return (
    <>
      <p className="border-b border-line-soft px-3 pt-1.5 pb-3">
        <span className="block truncate text-sm font-bold">{user.name}</span>
        <bdi dir="ltr" className="block truncate text-xs text-muted rtl:text-right">
          {user.email}
        </bdi>
      </p>
      <MenuLink href={localePath(locale, "/account")} icon={<UserIcon />}>
        {t.account}
      </MenuLink>
      <MenuLink href={localePath(locale, "/bookings")} icon={<BookingsIcon />}>
        {t.bookings}
      </MenuLink>
      <MenuLink href={localePath(locale, "/calendar")} icon={<CalendarIcon />}>
        {t.calendar}
      </MenuLink>
      <button type="button" className={cx(row, "border-t border-line-soft")} onClick={() => void leave()}>
        <LogOutIcon className="text-muted" />
        {t.logout}
      </button>
    </>
  );
}
