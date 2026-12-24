"use client";

import { HoldRefused, onLight, SEAT_FREE, SEAT_MINE, type SeatSession } from "@maq3ad/seatmap/core";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { settle } from "@/components/motion/play";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { RadioGroup, Select } from "@/components/ui/field";
import { CheckIcon, ClockIcon, CloseIcon, TrashIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { toast } from "@/components/ui/toast";
import type { MatchDetail, StadiumLayout } from "@/features/matches/api";
import { countFree, placeOf } from "@/features/matches/domain/stadium";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import { ticketErrorText } from "../domain/errors";
import { blockText, lostSeats, seatText } from "../domain/seats";
import { useSeatView } from "../use-seat-view";

/**
 * Choosing seats without the picture: category, block, row, then the seats themselves, all
 * native controls. It works on the same basket as the 3D stadium.
 */
export function SeatList({
  match,
  layout,
  session,
  checkoutHref,
}: {
  match: MatchDetail;
  layout: StadiumLayout;
  session: SeatSession;
  checkoutHref: string;
}) {
  const messages = useMessages("tickets");
  const t = messages.list;
  const errors = useMessages("common").errors;
  const locale = useLocale();
  const view = useSeatView(session);
  const [category, setCategory] = useState(match.categories[0]?.id ?? 1);
  const [blockIndex, setBlockIndex] = useState<number | null>(null);
  const [row, setRow] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  /** Ticked seats that somebody else took, until the visitor has chosen again. */
  const [lost, setLost] = useState<number[]>([]);

  const { status, basket, room, busy, hold } = view;
  const nameOf = (seat: number) => {
    const place = placeOf(layout, seat);
    return place
      ? seatText(messages.seatLine, { block: place.block.label, row: place.row, number: place.number }, locale)
      : "";
  };

  // A ticked seat that somebody else takes leaves the choice, and never without a word: the
  // visitor would keep fewer seats than they think.
  const seatsChanged = useEffectEvent((changed: number[]) => {
    const gone = lostSeats(picked, changed, session.view.status);
    if (gone.length === 0) return;
    setPicked(picked.filter((seat) => !gone.includes(seat)));
    setLost([...lost, ...gone]);
  });
  useEffect(
    () =>
      session.subscribe((event) => {
        if (event.type === "seats") seatsChanged(event.changed);
      }),
    [session],
  );

  const chosen = picked.filter((seat) => status[seat] === SEAT_FREE && !basket.includes(seat));
  const free = (n: number) => plural(locale, n, n === 0 ? { ...t.free, other: t.free.zero } : t.free);

  const blocks = layout.blocks
    .filter((block) => block.category === category)
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  const block = blocks.find((item) => item.index === blockIndex) ?? null;
  const seats = block?.rows.find(([number]) => number === row) ?? null;

  async function change(next: number[], done: string) {
    try {
      await session.setHold(next);
      setPicked([]);
      setLost([]);
      toast({ message: done, tone: "success" });
    } catch (error) {
      // Seats that somebody else was faster to are named where they leave the choice.
      if (error instanceof HoldRefused && lostSeats(chosen, error.seats, session.view.status).length > 0) return;
      // The seat source has already put a refusal into words.
      const message = error instanceof HoldRefused ? error.message : "";
      toast({ message: message || ticketErrorText(error, messages.errors, errors), tone: "danger" });
    }
  }

  /** Beside the button it matters to, wherever that is. */
  const lostNotice =
    lost.length > 0 ? (
      <Notice tone="warn" live className="mb-3">
        {fill(plural(locale, lost.length, t.lost), { seats: lost.map(nameOf).join(t.lostJoin) })}
      </Notice>
    ) : null;

  const holdButton = (
    <Button
      size="lg"
      block
      busy={busy}
      disabled={chosen.length === 0}
      onClick={() => change([...basket, ...chosen], plural(locale, basket.length + chosen.length, t.held))}
    >
      {chosen.length === 0 ? t.pickFirst : plural(locale, chosen.length, t.hold)}
    </Button>
  );

  return (
    <>
      <div className="arrive grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
        <div className="grid gap-6">
          <RadioGroup
            label={t.category}
            value={String(category)}
            onChange={(value) => {
              setCategory(Number(value));
              setBlockIndex(null);
              setRow(null);
            }}
            options={match.categories.map((item) => ({
              value: String(item.id),
              label: (
                <span className="flex flex-wrap items-center gap-x-3">
                  <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3.5 shrink-0">
                    <rect width="12" height="12" rx="3" fill={onLight(item.color)} />
                  </svg>
                  {item.name[locale]}
                  <Price minor={item.totalMinor} currency={match.currency} locale={locale} />
                </span>
              ),
              hint: free(
                layout.blocks
                  .filter((other) => other.category === item.id)
                  .reduce((sum, other) => sum + countFree(status, other.seatStart, other.seatCount), 0),
              ),
            }))}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={t.block}
              value={block ? String(block.index) : ""}
              onChange={(event) => {
                setBlockIndex(event.target.value ? Number(event.target.value) : null);
                setRow(null);
              }}
            >
              <option value="">{t.chooseBlock}</option>
              {blocks.map((item) => {
                const left = countFree(status, item.seatStart, item.seatCount);
                return (
                  <option key={item.index} value={item.index} disabled={left === 0}>
                    {fill("away" in item && item.away ? t.awayOption : t.blockOption, {
                      block: blockText(item.label, locale),
                      free: free(left),
                    })}
                  </option>
                );
              })}
            </Select>
            <Select
              label={t.row}
              value={seats ? String(seats[0]) : ""}
              disabled={!block}
              onChange={(event) => setRow(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">{t.chooseRow}</option>
              {block?.rows.map(([number, start, count]) => {
                const left = countFree(status, start, count);
                return (
                  <option key={number} value={number} disabled={left === 0}>
                    {fill(t.rowOption, { row: formatNumber(number, locale), free: free(left) })}
                  </option>
                );
              })}
            </Select>
          </div>

          {block && seats ? (
            <fieldset className="grid gap-3">
              <legend className="mb-1 font-bold">
                {fill(messages.blockRow, {
                  block: blockText(block.label, locale),
                  row: formatNumber(seats[0], locale),
                })}
              </legend>
              <p role="status" className="text-sm text-muted">
                {plural(locale, room - chosen.length, room === chosen.length ? { ...t.room, other: t.room.zero } : t.room)}
              </p>
              {/* Another row is other seats: they come on together. */}
              <ul key={seats[1]} className="arrive grid grid-cols-[repeat(auto-fill,minmax(2.875rem,1fr))] gap-2">
                {Array.from({ length: seats[2] }, (_, i) => {
                  const seat = seats[1] + i;
                  const held = basket.includes(seat);
                  const open = status[seat] === SEAT_FREE;
                  const on = chosen.includes(seat);
                  const state = held ? t.inBasket : status[seat] === SEAT_MINE ? t.yours : open ? "" : t.taken;
                  return (
                    <li key={seat}>
                      <SeatBox
                        name={fill(state ? t.seatState : t.seat, { number: formatNumber(i + 1, locale), state })}
                        number={formatNumber(i + 1, locale)}
                        look={held ? "held" : on ? "picked" : open ? "free" : "taken"}
                        disabled={!open || held || busy || (!on && chosen.length >= room)}
                        onChange={() => {
                          setPicked(on ? chosen.filter((other) => other !== seat) : [...chosen, seat]);
                          if (!on) setLost([]);
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
              <ul aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
                {(["free", "picked", "held", "taken"] as const).map((look) => (
                  <li key={look} className="flex items-center gap-2">
                    <span className={cx("grid size-5 place-items-center rounded-xs", looks[look])}>
                      {look === "held" ? <CheckIcon className="size-3" /> : look === "taken" ? <CloseIcon className="size-3" /> : null}
                    </span>
                    {{ free: t.legendFree, picked: t.legendPicked, held: t.legendHeld, taken: t.legendTaken }[look]}
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          <div className="max-w-112 max-lg:hidden">
            {lostNotice}
            {holdButton}
          </div>
        </div>

        <aside aria-label={t.basket} className="grid gap-4 lg:sticky lg:top-[calc(var(--mq-header-h)+1.5rem)]">
          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">{t.basket}</h2>
              {hold?.expiresAt ? (
                <span className="inline-flex items-center gap-1.5 text-sm text-accent-text">
                  <ClockIcon className="size-4" />
                  <span className="sr-only">{messages.seats.heldFor}</span>
                  <Countdown key={hold.expiresAt} to={hold.expiresAt} announce />
                </span>
              ) : null}
            </div>
            {hold ? (
              <>
                <ul className="grid divide-y divide-line-soft">
                  {hold.seats.map((line) => {
                    const name = nameOf(line.seat);
                    return (
                      <li key={line.seat} className="arrive flex flex-wrap items-center justify-between gap-x-2 py-1">
                        <span className="text-sm">{name}</span>
                        <span className="ms-auto flex items-center gap-1 text-sm">
                          <Price minor={line.totalMinor} currency={match.currency} locale={locale} />
                          <IconButton
                            label={fill(t.remove, { seat: name })}
                            icon={<TrashIcon className="size-4" />}
                            disabled={busy}
                            onClick={() =>
                              change(
                                basket.filter((seat) => seat !== line.seat),
                                t.removed,
                              )
                            }
                          />
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <BasketTotal match={match} totalMinor={hold.pricing.totalMinor} />
                <LinkButton href={checkoutHref} transitionTypes={["forward"]} size="lg" block className="arrive max-lg:hidden">
                  {t.checkout}
                </LinkButton>
              </>
            ) : (
              <p className="text-sm text-muted">{t.basketEmpty}</p>
            )}
          </Card>
        </aside>
      </div>

      {/*
        On phones the next step stays under the thumb: keep what is ticked, or go on. It is a
        child of the page itself, so that it can stick there from the top of the page on.
      */}
      <div className="above-nav sticky z-20 -mx-(--mq-gutter) mt-8 border-t border-line bg-bg-raised px-(--mq-gutter) py-3 lg:hidden">
        {lostNotice}
        {hold && chosen.length === 0 ? (
          <LinkButton href={checkoutHref} transitionTypes={["forward"]} size="lg" block className="pick">
            {t.checkout}
          </LinkButton>
        ) : (
          holdButton
        )}
      </div>
    </>
  );
}

function BasketTotal({ match, totalMinor }: { match: MatchDetail; totalMinor: number }) {
  const t = useMessages("common").price;
  const locale = useLocale();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line pt-3">
      <span className="grid">
        <span className="font-bold">{t.total}</span>
        <span className="text-xs text-muted">{t.inclusive}</span>
      </span>
      <Price rolling minor={totalMinor} currency={match.currency} locale={locale} className="text-xl font-bold" />
    </div>
  );
}

type Look = "free" | "picked" | "held" | "taken";

const looks: Record<Look, string> = {
  free: "border border-line-control bg-surface-2 text-text",
  picked: "border border-accent bg-accent text-accent-ink",
  held: "border border-accent-line bg-accent-soft text-accent-text",
  taken: "border border-line-soft text-subtle",
};

/** One seat: a tick box that looks like the back of a chair. */
function SeatBox({
  name,
  number,
  look,
  disabled,
  onChange,
}: {
  /** Its number, and why it cannot be had if it cannot. */
  name: string;
  number: ReactNode;
  look: Look;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className={cx(
        "relative grid h-12 place-items-center rounded-seat text-sm font-bold press",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
        looks[look],
        look === "taken" ? "line-through" : null,
        disabled && look === "free" ? "opacity-60" : null,
        !disabled && look === "free" ? "hover:border-accent hover:bg-surface-3" : null,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        aria-label={name}
        checked={look === "picked" || look === "held"}
        disabled={disabled}
        onChange={(event) => {
          if (event.currentTarget.checked) settle(event.currentTarget.parentElement);
          onChange();
        }}
      />
      <span aria-hidden="true">{number}</span>
      {look === "held" ? <CheckIcon className="arrive absolute end-1 top-1 size-3" /> : null}
    </label>
  );
}
