"use client";

import { useLayoutEffect, useState } from "react";
import { Input, type InputProps } from "@/components/ui/field";
import { useMessages } from "@/lib/messages";

/** A password field whose text can be shown; it hides again when the page is left. */
export function PasswordInput({
  shown: shownFromOutside = false,
  ...props
}: Omit<InputProps, "type" | "dir"> & {
  /** Shows the text from the start, for a password we made up for the visitor. */
  shown?: boolean;
}) {
  const t = useMessages("auth").fields;
  const [toggled, setToggled] = useState(false);
  const shown = toggled !== shownFromOutside;
  useLayoutEffect(() => () => setToggled(false), []);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} dir="ltr" autoCapitalize="none" spellCheck={false} />
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setToggled(!toggled)}
        className="link absolute end-0 top-0 text-sm after:absolute after:-inset-x-2 after:-top-3 after:-bottom-1"
      >
        {shown ? t.hidePassword : t.showPassword}
      </button>
    </div>
  );
}
