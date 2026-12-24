"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { RefreshIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";

type Props = {
  /** The id the picture is asked for by, and where to ask. */
  id: string;
  load: (id: string) => Promise<string>;
  /** The same thing in letters, under the picture. */
  code: string;
  codeLabel: string;
  /** What the picture is, for who cannot see it. */
  alt: string;
  enlarge: string;
  /** What the enlarged code is headed with. */
  title: string;
  hint: string;
  /** Under the enlarged code: what else can be done with it. */
  children?: ReactNode;
};

const letters = "text-2xl font-bold tracking-widest whitespace-nowrap text-green select-all md:text-xl";

/** The code that is shown at the door: large enough to be read, and larger still at a touch. */
export function EntryCode({ id, load, code, codeLabel, alt, enlarge, title, hint, children }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid justify-items-center max-w-44 gap-1 text-center md:gap-2">
      <button
        type="button"
        className="rounded-card border border-line bg-surface p-2 shadow-raised press md:p-2.5"
        aria-label={enlarge}
        onClick={() => setOpen(true)}
      >
        <CodePicture id={id} load={load} alt={alt} className="size-36 md:size-40" />
      </button>
      <p>
        <span className="sr-only">{codeLabel}</span>{" "}
        <bdi dir="ltr" className={letters}>
          {code}
        </bdi>
      </p>
      <p className="text-xs text-muted">{hint}</p>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} size="sm">
        <div className="grid justify-items-center gap-3 pb-2 text-center">
          <CodePicture id={id} load={load} alt={alt} className="size-[min(18rem,70vw)]" />
          <bdi dir="ltr" className={letters}>
            {code}
          </bdi>
          <p className="text-sm text-muted">{hint}</p>
          {children}
        </div>
      </Dialog>
    </div>
  );
}

/** The QR image the server draws, on the white it needs around it to be read. */
function CodePicture({ id, load, alt, className }: Pick<Props, "id" | "load" | "alt"> & { className: string }) {
  const t = useMessages("common").code;
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    load(id).then(
      (next) => {
        if (live) setSrc(next);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [id, load]);

  return (
    <span className={cx("grid place-items-center overflow-hidden rounded-xs bg-surface text-muted", className)}>
      {failed ? (
        <span role="status" className="grid justify-items-center gap-2 text-center text-xs">
          <RefreshIcon />
          {t.failed}
        </span>
      ) : src ? (
        <Image
          src={src}
          alt={alt}
          width={288}
          height={288}
          unoptimized
          // At the door there may be no connection: every code is there from the start.
          loading="eager"
          className="arrive size-full"
          onError={() => setFailed(true)}
        />
      ) : (
        <Spinner />
      )}
    </span>
  );
}
