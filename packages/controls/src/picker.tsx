"use client";

import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { CheckIcon, CloseIcon, SearchIcon } from "./icons";
import { searchKey, searchMatches } from "./search";

export type PickerItem = {
  value: string;
  label: string;
  /** What a search looks in, already passed through `searchKey`; the label when left out. */
  key?: string;
  disabled?: boolean;
  /** Language of the label when it is not the page's. */
  lang?: string;
  before?: ReactNode;
  after?: ReactNode;
};

export type PickerLabels = {
  /** Name and placeholder of the search box. */
  search: string;
  /** Shown when the search finds nothing. */
  empty: string;
  /** Name of the button that closes the sheet. */
  close: string;
};

type PickerOptions = {
  items: readonly PickerItem[];
  /** Value of the chosen item. */
  value: string | null;
  onChoose: (value: string) => void;
  /** The button that opens the list. */
  trigger: RefObject<HTMLElement | null>;
  /** What the list hangs from on a wide screen; the trigger when left out. */
  anchor?: RefObject<HTMLElement | null>;
  /** Where the keyboard goes after a choice; the trigger when left out. */
  after?: RefObject<HTMLElement | null>;
  /** Heads the sheet on a phone. */
  title: string;
  description?: string;
  labels: PickerLabels;
  searchable: boolean;
  disabled?: boolean;
  /** Width of the list on a wide screen, in pixels; as wide as what it hangs from when left out. */
  width?: number;
  /** A sheet of one height whatever it lists, so that searching does not make it jump. */
  tall?: boolean;
  /** Side of the row the tick of the chosen item is on. */
  tick?: "start" | "end";
};

/** A phone, or a screen too short for a list under its field: the list comes as a sheet. */
const narrow = "(max-width: 47.99rem), (max-height: 29.99rem)";

const wantsSheet = () =>
  typeof HTMLElement.prototype.showPopover !== "function" || window.matchMedia(narrow).matches;

const isDialog = (element: HTMLElement): element is HTMLDialogElement => element.tagName === "DIALOG";

function shut(element: HTMLElement | null): void {
  if (!element) return;
  if (isDialog(element)) {
    if (element.open) element.close();
    return;
  }
  try {
    if (element.matches(":popover-open")) element.hidePopover();
  } catch {
    // A browser without popovers never opened one.
  }
}

type RowProps = {
  item: PickerItem;
  id: string;
  index: number;
  active: boolean;
  chosen: boolean;
  tick: "start" | "end";
};

/** A list is often rebuilt with the same rows: a row is drawn again only when it changed. */
const sameRow = (a: RowProps, b: RowProps) =>
  a.id === b.id &&
  a.index === b.index &&
  a.active === b.active &&
  a.chosen === b.chosen &&
  a.tick === b.tick &&
  a.item.value === b.item.value &&
  a.item.label === b.item.label &&
  a.item.disabled === b.item.disabled &&
  a.item.lang === b.item.lang &&
  a.item.before === b.item.before &&
  a.item.after === b.item.after;

const Row = memo(function Row({ item, id, index, active, chosen, tick }: RowProps) {
  const mark = <CheckIcon className="mqc-tick" />;
  return (
    <div
      role="option"
      id={id}
      data-index={index}
      data-value={item.value}
      data-active={active ? "" : undefined}
      aria-selected={chosen}
      aria-disabled={item.disabled ? true : undefined}
      className="mqc-option"
    >
      {tick === "start" ? mark : null}
      {item.before}
      <span className="mqc-option-label" lang={item.lang}>
        {item.label}
      </span>
      {item.after}
      {tick === "end" ? mark : null}
    </div>
  );
}, sameRow);

/**
 * The list behind a field: under the field on a wide screen, a sheet from the bottom on a
 * phone. The same keys work in both, from the button, the search box and the list itself.
 */
export function usePicker({
  items,
  value,
  onChoose,
  trigger,
  anchor,
  after,
  title,
  description,
  labels,
  searchable,
  disabled = false,
  width,
  tall = false,
  tick = "start",
}: PickerOptions) {
  const base = useId();
  const listId = `${base}-list`;
  const [view, setView] = useState({ open: false, sheet: false, used: false });
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  /** The row the keyboard is on has to be brought into view after the next render. */
  const follow = useRef(false);
  const typed = useRef({ text: "", at: 0 });
  /** Whether the button was last used from the keyboard: decides where a sheet puts it. */
  const byKeys = useRef(false);
  /** Whether the row in use was reached with keys: only then is it outlined. */
  const [keyed, setKeyed] = useState(false);

  const shown = query ? items.filter((item) => searchMatches(item.key ?? searchKey(item.label), query)) : items;
  const current =
    shown.find((item) => item.value === active && !item.disabled) ?? shown.find((item) => !item.disabled) ?? null;
  const currentIndex = current ? shown.indexOf(current) : -1;
  const activeId = view.open && currentIndex >= 0 ? `${base}-${currentIndex}` : undefined;

  function open(seed = ""): void {
    if (disabled || view.open) return;
    setQuery(seed);
    setActive(seed ? null : value);
    setKeyed(byKeys.current);
    follow.current = true;
    setView({ open: true, sheet: wantsSheet(), used: true });
  }

  /** `back` returns the keyboard to the button; a closing sheet does that by itself. */
  function close(back: boolean): void {
    if (!view.open) return;
    shut(panel.current);
    setView({ ...view, open: false });
    if (back) trigger.current?.focus({ preventScroll: true });
  }

  function choose(item: PickerItem): void {
    if (item.disabled) return;
    shut(panel.current);
    setView({ ...view, open: false });
    onChoose(item.value);
    (after?.current ?? trigger.current)?.focus({ preventScroll: true });
  }

  function move(to: "next" | "previous" | "first" | "last"): void {
    const enabled = shown.filter((item) => !item.disabled);
    if (enabled.length === 0) return;
    const at = current ? enabled.indexOf(current) : -1;
    const index =
      to === "first" ? 0 : to === "last" ? enabled.length - 1 : to === "next" ? at + 1 : Math.max(at, 0) - 1;
    const target = enabled[Math.min(enabled.length - 1, Math.max(0, index))];
    if (!target) return;
    follow.current = true;
    setActive(target.value);
  }

  /** As in a native list: typing the beginning of a label goes to it. */
  function jumpTo(character: string): void {
    const now = Date.now();
    const text = now - typed.current.at < 700 ? typed.current.text + character : character;
    typed.current = { text, at: now };
    const wanted = searchKey(text);
    const found = items.find((item) => !item.disabled && searchKey(item.label).startsWith(wanted));
    if (!found) return;
    follow.current = true;
    setActive(found.value);
  }

  const isCharacter = (event: KeyboardEvent) =>
    event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;

  function onListKey(event: KeyboardEvent<HTMLElement>): void {
    if (event.nativeEvent.isComposing) return;
    setKeyed(true);
    const inSearch = event.target === search.current;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move("next");
        break;
      case "ArrowUp":
        event.preventDefault();
        move("previous");
        break;
      case "Home":
      case "End":
        // In the search box these belong to the text.
        if (inSearch) break;
        event.preventDefault();
        move(event.key === "Home" ? "first" : "last");
        break;
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        move(event.key === "PageDown" ? "last" : "first");
        break;
      case " ":
        if (inSearch) break;
        event.preventDefault();
        if (current) choose(current);
        break;
      case "Enter":
        // Also keeps Enter in the search box from sending the form around the field.
        event.preventDefault();
        if (current) choose(current);
        break;
      case "Escape":
        // The sheet is a dialog and the browser closes it. Under a field the list closes
        // alone: a dialog the field may stand in stays open.
        if (view.sheet) break;
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      default:
        if (!inSearch && !searchable && isCharacter(event)) jumpTo(event.key);
    }
  }

  function onTriggerKey(event: KeyboardEvent<HTMLElement>): void {
    if (disabled || event.nativeEvent.isComposing) return;
    byKeys.current = true;
    if (view.open) {
      onListKey(event);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open();
    } else if (isCharacter(event)) {
      event.preventDefault();
      if (searchable) {
        open(event.key);
      } else {
        open();
        jumpTo(event.key);
      }
    }
    // Enter and Space press the button itself.
  }

  /** The keyboard left for somewhere else on the page: a list under a field closes. */
  function onBlur(event: FocusEvent<HTMLElement>): void {
    const next = event.relatedTarget as Node | null;
    if (!view.open || view.sheet || !next) return;
    if (panel.current?.contains(next) || trigger.current?.contains(next)) return;
    close(false);
  }

  const rowOf = (target: EventTarget): PickerItem | null => {
    const row = (target as Element).closest<HTMLElement>("[data-index]");
    return row ? (shown[Number(row.dataset.index)] ?? null) : null;
  };

  function onPick(event: MouseEvent<HTMLElement>): void {
    const item = rowOf(event.target);
    if (item) choose(item);
  }

  function onHover(event: ReactPointerEvent<HTMLElement>): void {
    if (event.pointerType !== "mouse") return;
    const item = rowOf(event.target);
    if (!item || item.disabled) return;
    setKeyed(false);
    if (item !== current) setActive(item.value);
  }

  useEffect(() => {
    const button = trigger.current;
    if (!button) return;
    const pointed = () => {
      byKeys.current = false;
    };
    button.addEventListener("pointerdown", pointed);
    return () => button.removeEventListener("pointerdown", pointed);
  }, [trigger]);

  // Shows the list and, under a field, keeps it there while the page moves.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!view.open || !element) return;
    if (isDialog(element)) {
      if (!element.open) {
        element.style.height = "";
        element.showModal();
        // A list that is searched keeps the height it opened with: a sheet that shrinks with
        // every letter jumps under the finger.
        if (searchable) element.style.height = `${element.offsetHeight}px`;
        // From the keyboard a sheet goes on in its search box. A touch lands on the list
        // instead, so that no keyboard comes up over it.
        (byKeys.current && searchable ? search.current : list.current)?.focus({ preventScroll: true });
      }
      return () => shut(element);
    }

    element.style.maxHeight = "none";
    element.showPopover();
    /** Height of the whole list, measured once: measuring again would scroll it back to the top. */
    const natural = element.offsetHeight;
    let frame = 0;

    const place = () => {
      const box = (anchor?.current ?? trigger.current)?.getBoundingClientRect();
      if (!box) return;
      const edge = 12;
      const gap = 6;
      const pageWidth = document.documentElement.clientWidth;
      const pageHeight = window.innerHeight;
      const wide = Math.min(Math.max(width ?? box.width, 192), pageWidth - edge * 2);
      const rtl = getComputedStyle(element).direction === "rtl";
      const left = Math.min(Math.max(rtl ? box.right - wide : box.left, edge), pageWidth - edge - wide);
      const below = pageHeight - box.bottom - gap - edge;
      const above = box.top - gap - edge;
      // The list stays under its field while a good part of it fits there: above the field it
      // covers what the page shows there.
      const up = below < Math.min(natural, 280) && above > below;
      element.style.width = `${wide}px`;
      element.style.left = `${left}px`;
      element.style.maxHeight = `${Math.max(144, Math.min(up ? above : below, 384))}px`;
      element.style.top = up ? "auto" : `${box.bottom + gap}px`;
      element.style.bottom = up ? `${pageHeight - box.top + gap}px` : "auto";
      element.dataset.side = up ? "top" : "bottom";
    };
    const again = (event: Event) => {
      // The list's own scrolling moves nothing.
      if (event.target instanceof Node && element.contains(event.target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const away = () => setView((now) => (now.open ? { ...now, open: false } : now));
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!element.contains(target) && !trigger.current?.contains(target)) away();
    };
    const media = window.matchMedia(narrow);

    place();
    if (searchable && search.current) {
      search.current.focus({ preventScroll: true });
      const end = search.current.value.length;
      search.current.setSelectionRange(end, end);
    }
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, { capture: true, passive: true });
    document.addEventListener("pointerdown", outside, true);
    media.addEventListener("change", away);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, { capture: true });
      document.removeEventListener("pointerdown", outside, true);
      media.removeEventListener("change", away);
      shut(element);
    };
  }, [view.open, view.sheet, searchable, width, anchor, trigger]);

  // After the keyboard moved: the row it is on is in view.
  useLayoutEffect(() => {
    if (!view.open || !follow.current) return;
    follow.current = false;
    const box = list.current;
    const row = activeId ? document.getElementById(activeId) : null;
    if (!box) return;
    if (!row) {
      box.scrollTop = 0;
      return;
    }
    const space = 6;
    if (row.offsetTop - space < box.scrollTop) box.scrollTop = row.offsetTop - space;
    else if (row.offsetTop + row.offsetHeight + space > box.scrollTop + box.clientHeight) {
      box.scrollTop = row.offsetTop + row.offsetHeight + space - box.clientHeight;
    }
  });

  const body = view.used ? (
    <>
      {searchable ? (
        <div className="mqc-search">
          <SearchIcon className="mqc-search-icon" />
          <input
            ref={search}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            role="combobox"
            aria-expanded={view.open}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label={labels.search}
            placeholder={labels.search}
            className="mqc-search-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(null);
              setKeyed(true);
              follow.current = true;
            }}
            onKeyDown={onListKey}
          />
        </div>
      ) : null}
      <div
        ref={list}
        id={listId}
        role="listbox"
        aria-label={title}
        aria-activedescendant={activeId}
        tabIndex={view.sheet ? 0 : -1}
        hidden={shown.length === 0}
        data-keys={keyed ? "" : undefined}
        className="mqc-list"
        // The keyboard stays where it is while the mouse chooses.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onPick}
        onPointerMove={onHover}
        onKeyDown={onListKey}
      >
        {shown.map((item, index) => (
          <Row
            key={item.value}
            item={item}
            id={`${base}-${index}`}
            index={index}
            active={item === current}
            chosen={item.value === value}
            tick={tick}
          />
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="mqc-empty" role="status">
          {labels.empty}
        </p>
      ) : null}
    </>
  ) : null;

  const element = view.sheet ? (
    <dialog
      key="sheet"
      ref={(node) => {
        panel.current = node;
      }}
      className="mqc-panel mqc-sheet"
      data-tall={tall ? "" : undefined}
      aria-labelledby={`${base}-title`}
      aria-describedby={description ? `${base}-description` : undefined}
      onClose={() => setView((now) => (now.open ? { ...now, open: false } : now))}
      // A press beside the sheet lands on the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) close(false);
      }}
    >
      <div className="mqc-head">
        <div className="mqc-heading">
          <h2 id={`${base}-title`} className="mqc-title">
            {title}
          </h2>
          {description ? (
            <p id={`${base}-description`} className="mqc-description">
              {description}
            </p>
          ) : null}
        </div>
        <button type="button" className="mqc-close" aria-label={labels.close} onClick={() => close(false)}>
          <CloseIcon />
        </button>
      </div>
      {body}
    </dialog>
  ) : (
    <div
      key="list"
      ref={(node) => {
        panel.current = node;
      }}
      popover="manual"
      className="mqc-panel mqc-pop"
      onBlur={onBlur}
    >
      {body}
    </div>
  );

  return {
    open: view.open,
    listId,
    /** For the button when the keyboard stays on it: the row the arrows are on. */
    activeId: searchable || view.sheet ? undefined : activeId,
    toggle: () => (view.open ? close(true) : open()),
    onTriggerKey,
    onBlur,
    element,
  };
}
