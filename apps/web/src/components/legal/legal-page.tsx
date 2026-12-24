import type { ReactNode } from "react";
import { Page } from "@/components/ui/page";
import { RichText } from "@/components/ui/rich-text";
import type { Dictionary, Locale } from "@/i18n";
import { formatDay } from "@/lib/format";
import { LEGAL_UPDATED, TERMS_VERSION, type LegalDocument, type LegalSection } from "@/lib/legal";
import { fill } from "@/lib/text";
import { legalValues } from "./values";

type Values = Record<string, ReactNode>;

/** One legal page: its version, a list of its parts, and the text in a readable column. */
export function LegalPage({
  locale,
  dict,
  doc,
  children,
}: {
  locale: Locale;
  dict: Dictionary;
  doc: LegalDocument;
  /** Shown between the introduction and the first part. */
  children?: ReactNode;
}) {
  const t = dict.legal;
  const values = legalValues(locale, dict);
  // Two parts need no list of parts.
  const toc = doc.sections.length < 3 ? null : (
    <ul className="grid">
      {doc.sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="inline-flex min-h-11 items-center text-sm text-muted transition-colors hover:text-text lg:min-h-9"
          >
            {section.title}
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <Page>
      <header className="mb-5 grid gap-2 md:mb-12 md:gap-3">
        {/* A phone shows it in its top bar. */}
        <h1 className="text-3xl max-md:sr-only">{doc.title}</h1>
        <p className="max-w-prose text-muted md:text-lg">{doc.intro}</p>
        <p className="flex flex-wrap gap-x-5 text-sm text-subtle">
          <span>{fill(t.updated, { date: formatDay(LEGAL_UPDATED, locale, "date") })}</span>
          <span>
            <RichText text={t.version} values={{ version: <bdi dir="ltr">{TERMS_VERSION}</bdi> }} />
          </span>
        </p>
      </header>
      <div className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-16">
        {toc ? (
          <details className="group rounded-control border border-line bg-surface lg:hidden">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between px-3.5 font-bold md:min-h-12 md:px-4">
              {t.onThisPage}
              <span
                aria-hidden="true"
                className="size-2.5 -translate-y-0.5 rotate-45 border-r-2 border-b-2 border-muted transition-transform group-open:translate-y-0.5 group-open:-rotate-135"
              />
            </summary>
            <nav aria-label={t.onThisPage} className="px-3.5 pb-2 md:px-4 md:pb-3">
              {toc}
            </nav>
          </details>
        ) : null}
        {/* A printed sheet from tablets up; a phone has no room to spare for its margins. */}
        <div className="max-w-prose min-w-0 md:max-w-[calc(var(--container-prose)+6rem)] md:rounded-panel md:border md:border-line md:bg-surface md:px-12 md:py-10">
          {children}
          <div className="grid gap-7 md:gap-12">
            {doc.sections.map((section) => (
              <Part key={section.id} section={section} values={values} />
            ))}
          </div>
        </div>
        {toc ? (
          <nav aria-label={t.onThisPage} className="hidden lg:block">
            <div className="sticky top-[calc(var(--mq-header-h)+2rem)]">
              <p className="mb-2 text-sm font-bold">{t.onThisPage}</p>
              {toc}
            </div>
          </nav>
        ) : null}
      </div>
    </Page>
  );
}

function Part({ section, values }: { section: LegalSection; values: Values }) {
  const paragraph = (text: string) => (
    <p key={text}>
      <RichText text={text} values={values} />
    </p>
  );
  return (
    <section aria-labelledby={section.id} className="grid gap-2 md:gap-3">
      <h2 id={section.id} className="text-xl">
        {section.title}
      </h2>
      {section.text?.map(paragraph)}
      {section.list ? (
        <ul className="grid list-disc gap-1.5 ps-5 marker:text-green md:gap-2">
          {section.list.map((item) => (
            <li key={item} className="ps-1">
              <RichText text={item} values={values} />
            </li>
          ))}
        </ul>
      ) : null}
      {section.table ? <FactTable table={section.table} values={values} label={section.id} /> : null}
      {section.after?.map(paragraph)}
    </section>
  );
}

/**
 * A table from tablets up and stacked entries on phones. The roles are written out because
 * browsers drop a table's meaning when its display changes.
 */
function FactTable({
  table,
  values,
  label,
}: {
  table: NonNullable<LegalSection["table"]>;
  values: Values;
  label: string;
}) {
  return (
    <table
      role="table"
      aria-labelledby={label}
      className="block w-full border-t border-line text-sm md:table md:border-collapse"
    >
      <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
        <tr role="row">
          {table.head.map((name) => (
            <th key={name} role="columnheader" scope="col" className="py-2.5 pe-5 text-start font-bold text-muted">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block md:table-row-group">
        {table.rows.map(([first = "", ...rest]) => (
          <tr key={first} role="row" className="block border-b border-line py-3 md:table-row md:border-t md:py-0">
            <th
              role="rowheader"
              scope="row"
              className="mb-1.5 block text-start align-top font-bold md:mb-0 md:table-cell md:w-[36%] md:py-3.5 md:pe-5"
            >
              <Cell text={first} values={values} />
            </th>
            {rest.map((text, index) => (
              <td key={index} role="cell" className="block align-top text-muted md:table-cell md:py-3.5 md:pe-5 md:last:pe-0">
                <span aria-hidden="true" className="text-subtle md:hidden">
                  {table.head[index + 1]}:{" "}
                </span>
                <Cell text={text} values={values} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Names of cookies and storage keys stay left to right inside Arabic text. */
function Cell({ text, values }: { text: string; values: Values }) {
  if (/^[\w:]+$/.test(text) && /[_:]/.test(text)) {
    return (
      <bdi dir="ltr" className="break-all">
        {text}
      </bdi>
    );
  }
  return <RichText text={text} values={values} />;
}
