"use client";

import { useLayoutEffect, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/field";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { useMessages } from "@/lib/messages";

/** A password field whose text can be shown; it hides again when the page is left. */
export function PasswordInput({
  shown: shownFromOutside = false,
  ...props
}: Omit<InputProps, "type" | "dir" | "end"> & {
  /** Shows the text from the start, for a password we made up for the visitor. */
  shown?: boolean;
}) {
  const t = useMessages("auth").fields;
  const [toggled, setToggled] = useState(false);
  const shown = toggled !== shownFromOutside;
  useLayoutEffect(() => () => setToggled(false), []);
  return (
    <Input
      {...props}
      type={shown ? "text" : "password"}
      dir="ltr"
      autoCapitalize="none"
      spellCheck={false}
      end={
        <IconButton
          label={shown ? t.hidePassword : t.showPassword}
          icon={shown ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
          onClick={() => setToggled(!toggled)}
        />
      }
    />
  );
}
