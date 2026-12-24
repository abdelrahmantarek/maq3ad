import { Children, Fragment, isValidElement, type ReactNode } from "react";

export type ChoiceOption = {
  value: string;
  label: string;
  disabled?: boolean;
  /** Language of the label when it differs from the page's (a language's own name). */
  lang?: string;
};

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

type OptionProps = {
  value?: string | number | readonly string[];
  label?: string;
  disabled?: boolean;
  lang?: string;
  children?: ReactNode;
};

/** The <option> elements of a select's children, in order; groups pass on that they are disabled. */
export function readOptions(children: ReactNode, disabled = false): ChoiceOption[] {
  const found: ChoiceOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    const props = child.props;
    if (child.type === "option") {
      const label = props.label ?? textOf(props.children);
      found.push({
        value: String(props.value ?? label),
        label,
        ...(disabled || props.disabled ? { disabled: true } : {}),
        ...(props.lang ? { lang: props.lang } : {}),
      });
    } else if (child.type === "optgroup" || child.type === Fragment) {
      found.push(...readOptions(props.children, disabled || Boolean(props.disabled)));
    }
  });
  return found;
}
