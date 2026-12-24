"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BookingStatusPill, type BookingStatus } from "@/components/booking/booking-status";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { ConsentCheckbox, useConsentForm } from "@/components/booking/consent-checkbox";
import { ContactFields, useContactForm } from "@/components/booking/contact-fields";
import { DemoPayPanel } from "@/components/booking/demo-pay-panel";
import { HoldTimer } from "@/components/booking/hold-timer";
import { PriceSummary } from "@/components/booking/price-summary";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { Card, CardLink } from "@/components/ui/card";
import { Chip, ChipToggle } from "@/components/ui/chip";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Checkbox, Input, RadioGroup, Select, Textarea } from "@/components/ui/field";
import * as icons from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Section } from "@/components/ui/page";
import { Pagination } from "@/components/ui/pagination";
import { PhoneInput } from "@/components/ui/phone-input";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { Segmented, SegmentedLinks, Tabs } from "@/components/ui/segmented";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Ticket, TicketCut, TicketHeader, TicketSkeleton } from "@/components/ui/ticket";
import { toast } from "@/components/ui/toast";
import { ApiError, mockDelay } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { Samples } from "./samples";

const cairo = "Africa/Cairo";
const statuses: BookingStatus[] = ["held", "pendingPayment", "confirmed", "completed", "cancelled", "expired", "noShow"];

export function UiKit({ s }: { s: Samples }) {
  const locale = useLocale();
  const t = useMessages("common");
  const [failing, setFailing] = useState(true);
  const [shown, setShown] = useState(false);
  const [phone, setPhone] = useState("");
  const [view, setView] = useState<"month" | "list">("month");
  const [slot, setSlot] = useState<"evening" | "morning">("evening");
  const [dialog, setDialog] = useState<"center" | "side" | null>(null);

  return (
    <div className="grid gap-9 md:gap-14">
      <Section id="type" title={s.sections.type}>
        <div className="grid gap-3">
          <p className="text-4xl font-bold">{s.headline}</p>
          <p className="text-3xl font-bold">{s.headline}</p>
          <p className="text-2xl font-bold">{s.headline}</p>
          <p className="text-xl font-bold">{s.headline}</p>
          <p className="max-w-prose">
            <RichText
              text={s.paragraph}
              values={{
                link: (
                  <a className="link" href="#type">
                    {s.link}
                  </a>
                ),
              }}
            />
          </p>
          <p className="text-sm text-muted">{s.fieldHint}</p>
          <p className="text-xs text-subtle">{s.fieldHint}</p>
          <p className="text-xl font-bold">
            <Price minor={126000} locale={locale} /> <Price minor={1234550} locale={locale} className="text-muted" />
          </p>
        </div>
      </Section>

      <Section id="buttons" title={s.sections.buttons}>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" icon={<icons.SeatIcon />}>
            {s.primary}
          </Button>
          <Button>{s.primary}</Button>
          <Button variant="green">{s.secondary}</Button>
          <Button variant="secondary" icon={<icons.PitchIcon />}>
            {s.secondary}
          </Button>
          <Button variant="ghost">{s.ghost}</Button>
          <Button variant="danger">{s.danger}</Button>
          <Button size="sm">{s.small}</Button>
          <Button size="sm" variant="secondary">
            {s.small}
          </Button>
          <Button busy>{s.busy}</Button>
          <Button disabled>{s.primary}</Button>
          <Button variant="green" disabled>
            {s.secondary}
          </Button>
          <Button variant="secondary" disabled>
            {s.secondary}
          </Button>
          <LinkButton href="#buttons" variant="secondary">
            {s.link}
          </LinkButton>
          <LinkButton href={localePath(locale, "/ui-kit/immersive")} variant="secondary">
            {s.immersive.open}
          </LinkButton>
          <IconButton label={t.actions.close} icon={<icons.CloseIcon />} />
          <IconButton label={t.ui.next} icon={<icons.ChevronEndIcon />} variant="secondary" />
          <span className="on-green inline-flex rounded-control">
            <IconButton label={t.actions.close} icon={<icons.CloseIcon />} variant="on-green" />
          </span>
          <Spinner />
        </div>
      </Section>

      <Section id="fields" title={s.sections.fields}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label={s.field} hint={s.fieldHint} name="team" />
          <Input label={s.field} error={failing ? s.fieldError : null} onChange={(e) => setFailing(!e.target.value)} />
          <Select label={s.sport} defaultValue={s.sports[0]}>
            {s.sports.map((sport) => (
              <option key={sport}>{sport}</option>
            ))}
          </Select>
          <Select label={s.team} defaultValue="" optional>
            <option value="">{s.anyTeam}</option>
            {s.teams.map((team) => (
              <option key={team}>{team}</option>
            ))}
          </Select>
          <PhoneInput label={s.phone} value={phone} onChange={setPhone} optional />
          <Input label={s.search} hideLabel placeholder={s.search} start={<icons.SearchIcon />} type="search" optional />
          <Input label={s.locked} value="+44 7700 900000" dir="ltr" readOnly locked />
          <Input
            label={s.password}
            type={shown ? "text" : "password"}
            defaultValue="maq3ad-demo"
            autoComplete="off"
            dir="ltr"
            end={
              <IconButton
                label={s.showPassword}
                aria-pressed={shown}
                icon={shown ? <icons.EyeOffIcon /> : <icons.EyeIcon />}
                onClick={() => setShown(!shown)}
              />
            }
          />
          <Textarea label={s.notes} optional />
        </div>
      </Section>

      <Section id="choices" title={s.sections.choices}>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="grid content-start gap-5">
            <Checkbox label={s.remember} defaultChecked />
            <Checkbox label={s.remember} error={s.fieldError} />
            <Segmented
              label={s.view}
              value={view}
              onChange={setView}
              options={[
                { value: "month", label: s.month, icon: <icons.CalendarIcon /> },
                { value: "list", label: s.list },
              ]}
            />
            <SegmentedLinks
              label={s.view}
              items={[
                { href: "#choices", label: s.month, current: true },
                { href: "#type", label: s.list, current: false },
              ]}
            />
          </div>
          <div className="grid content-start gap-5">
            <RadioGroup
              label={s.time}
              value={slot}
              onChange={setSlot}
              options={[
                { value: "evening", label: s.evening, hint: s.eveningHint },
                { value: "morning", label: s.morning, hint: s.morningHint },
              ]}
            />
            <Tabs
              label={s.tabs}
              tabs={[
                { id: "info", label: s.tab1, content: s.tab1Text },
                { id: "way", label: s.tab2, content: s.tab2Text },
              ]}
            />
          </div>
        </div>
        <Pagination path={localePath(locale, "/ui-kit")} page={6} pageSize={10} total={118} />
      </Section>

      <Section id="badges" title={s.sections.badges}>
        <div className="flex flex-wrap gap-2.5">
          <Badge>{s.badge}</Badge>
          <Badge tone="accent">{s.badge}</Badge>
          <Badge tone="pitch" icon={<icons.PitchIcon className="size-3.5" />}>
            {s.badgePitch}
          </Badge>
          <Badge tone="warn">{s.badgeDemo}</Badge>
          {statuses.map((status) => (
            <BookingStatusPill key={status} status={status} />
          ))}
          <StatusPill tone="info">{s.badge}</StatusPill>
          <StatusPill tone="accent">{s.badge}</StatusPill>
        </div>
        <Chips s={s} />
      </Section>

      <Section id="cards" title={s.sections.cards}>
        <div className="grid gap-4 md:grid-cols-2">
          <CardLink href="#cards">
            <h3 className="text-lg">{s.cardTitle}</h3>
            <p className="text-sm text-muted">{s.cardText}</p>
          </CardLink>
          <Card>{s.plainCard}</Card>
        </div>
      </Section>

      <Section id="tickets" title={s.sections.tickets}>
        <Ticket className="md:grid md:grid-cols-[minmax(0,1fr)_auto_14rem] md:grid-rows-[auto_1fr]">
          <TicketHeader className="md:col-span-full md:col-start-1 md:row-start-1">
            <h3 className="text-sm">{s.cardTitle}</h3>
            <span className="font-normal text-green-muted">{s.badge}</span>
          </TicketHeader>
          <p className="p-3.5 md:col-start-1 md:row-start-2 md:p-5">{s.ticketText}</p>
          <TicketCut from="md" className="md:col-start-2 md:row-span-2 md:row-start-1" />
          <div className="grid content-center gap-2.5 p-3.5 md:gap-3 md:p-5 md:col-start-3 md:row-start-2">
            <Price minor={26250} locale={locale} className="text-center text-xl font-bold text-success" />
            <Button>{s.primary}</Button>
          </div>
        </Ticket>
        <div className="grid gap-4 md:grid-cols-3">
          <CardLink href="#tickets" padded={false} className="flex flex-col">
            <div className="grid gap-1 p-3.5 md:p-4">
              <h3 className="text-lg">{s.cardTitle}</h3>
              <p className="text-sm text-muted">{s.cardText}</p>
            </div>
            <TicketCut />
            <Price minor={26250} locale={locale} className="p-3.5 font-bold text-success md:p-4" />
          </CardLink>
          <LoadingRegion label={t.ui.loading}>
            <TicketSkeleton />
          </LoadingRegion>
          <div className="on-green scallop-t rounded-b-card p-3.5 pt-5 md:p-4 md:pt-6">{s.onGreen}</div>
        </div>
      </Section>

      <Later seconds={3 * 86_400 + 5 * 3600 + 724}>
        {(iso) => (
          <Section id="time" title={s.sections.time}>
            <div className="grid gap-4">
              <p className="text-sm text-muted">{s.board}</p>
              <Countdown to={iso} variant="board" />
              <p>
                <RichText text={s.clock} values={{ clock: <Countdown to={iso} /> }} />
              </p>
              <TenMinutes label={s.startClock} />
              <p>
                <RichText
                  text={s.deadline}
                  values={{
                    deadline: <DateTime iso={iso} timeZone={cairo} locale={locale} format="dateTimeLong" showZone />,
                  }}
                />
              </p>
            </div>
          </Section>
        )}
      </Later>

      <Section id="feedback" title={s.sections.feedback}>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialog("center")}>
            {s.openDialog}
          </Button>
          <Button variant="secondary" onClick={() => setDialog("side")}>
            {s.openSide}
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast({ message: s.toast, tone: "success", action: { label: s.undo, onAction() {} } })}
          >
            {s.showToast}
          </Button>
          <Button variant="secondary" onClick={() => toast({ message: s.toastError, tone: "danger" })}>
            {s.showToastError}
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Notice>{s.noticeInfo}</Notice>
          <Notice tone="success">{s.noticeSuccess}</Notice>
          <Notice tone="warn" title={s.noticeWarn} action={<Button size="sm">{s.danger}</Button>}>
            {s.noticeWarnText}
          </Notice>
          <Notice tone="danger">{s.toastError}</Notice>
        </div>
        <Dialog
          open={dialog !== null}
          placement={dialog ?? "center"}
          onClose={() => setDialog(null)}
          title={s.dialogTitle}
          description={s.dialogText}
          footer={
            <>
              <Button variant="danger" onClick={() => setDialog(null)}>
                {s.danger}
              </Button>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {s.keep}
              </Button>
            </>
          }
        >
          <Input label={s.field} hint={s.fieldHint} />
        </Dialog>
      </Section>

      <Section id="states" title={s.sections.states}>
        <div className="grid gap-4 md:grid-cols-3">
          <LoadingRegion label={t.ui.loading} className="grid content-start gap-3">
            <Skeleton className="h-32 w-full rounded-card" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
          </LoadingRegion>
          <EmptyState
            headingLevel={3}
            icon={<icons.TicketIcon />}
            title={s.emptyTitle}
            action={<LinkButton href={localePath(locale, "/matches")}>{s.primary}</LinkButton>}
          >
            {s.emptyText}
          </EmptyState>
          <ErrorState error={networkError} onRetry={() => toast({ message: s.toast })} />
        </div>
      </Section>

      <BookingParts s={s} />

      <Section id="icons" title={s.sections.icons}>
        <ul className="flex flex-wrap gap-4 text-muted">
          {Object.entries(icons).map(([name, Icon]) => (
            <li key={name} title={name}>
              <Icon />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function Chips({ s }: { s: Samples }) {
  const [seats, setSeats] = useState([12, 13]);
  const [on, setOn] = useState(true);
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Chip>{s.badge}</Chip>
      <Chip tone="green">{s.badgePitch}</Chip>
      {seats.map((seat) => (
        <Chip
          key={seat}
          tone="accent"
          removeLabel={`${s.removeSeat} ${seat}`}
          onRemove={() => setSeats(seats.filter((other) => other !== seat))}
        >
          {`${s.seat} ${seat}`}
        </Chip>
      ))}
      <ChipToggle pressed={on} onClick={() => setOn(!on)}>
        {s.evening}
      </ChipToggle>
      <ChipToggle pressed={!on} onClick={() => setOn(!on)}>
        {s.morning}
      </ChipToggle>
    </div>
  );
}

const networkError = new ApiError({ status: 0, code: "network_error", message: "" });

function BookingParts({ s }: { s: Samples }) {
  const contact = useContactForm();
  const consent = useConsentForm();
  const [over, setOver] = useState(false);
  const pricing = { subtotalMinor: 120000, feesMinor: 6000, totalMinor: 126000, currency: "SAR" };

  return (
    <Later seconds={9 * 60 + 42}>
      {(iso, restart) => (
        <Section id="booking" title={s.sections.booking}>
          <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
            <Card className="grid gap-5 md:gap-6">
              <HoldTimer expiresAt={iso} kind="hold" />
              <ContactFields form={contact} />
              <ConsentCheckbox form={consent} />
              <Button
                variant="secondary"
                className="justify-self-start"
                onClick={() => {
                  if (contact.validate() && consent.validate()) toast({ message: s.accepted, tone: "success" });
                }}
              >
                {s.checkContact}
              </Button>
              <CancellationNotice kind="pitch" totalMinor={126000} deadline={iso} timeZone={cairo} cancellable={false} />
            </Card>
            <Card className="grid gap-5 md:gap-6">
              <PriceSummary
                pricing={pricing}
                lines={[{ key: "a", label: s.lines[0], detail: s.lineDetail, totalMinor: 126000 }]}
              />
              <HoldTimer expiresAt={iso} kind="payment" compact onExpire={() => setOver(true)} />
              <CancellationNotice kind="tickets" totalMinor={126000} deadline={iso} timeZone={cairo} cancellable />
              <DemoPayPanel
                totalMinor={126000}
                disabled={over}
                onPay={async (outcome) => {
                  await mockDelay(900);
                  if (outcome === "decline") return "declined";
                  throw networkError;
                }}
              />
              <Button variant="ghost" size="sm" onClick={() => restart(3)}>
                {s.expire}
              </Button>
            </Card>
          </div>
        </Section>
      )}
    </Later>
  );
}

/** A moment some seconds from now. Known only in the browser, so prerendering stays possible. */
/** Starts a clock of ten minutes at the press, as a hold does. */
function TenMinutes({ label }: { label: string }) {
  const [end, setEnd] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={() => setEnd(new Date(serverNow() + 600_000).toISOString())}>
        {label}
      </Button>
      {end ? <Countdown key={end} to={end} /> : null}
    </div>
  );
}

function Later({ seconds, children }: { seconds: number; children: (iso: string, restart: (s: number) => void) => ReactNode }) {
  const [iso, setIso] = useState("2027-01-15T18:00:00Z");
  const restart = (s: number) => setIso(new Date(serverNow() + s * 1000).toISOString());
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIso(new Date(serverNow() + seconds * 1000).toISOString());
  }, [seconds]);
  return children(iso, restart);
}
