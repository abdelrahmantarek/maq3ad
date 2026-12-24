# Shared controls

The select and the phone field of the customer site and the staff panel: one
source for how they look and behave.

- **`SelectControl`** is written like a native select, with `<option>` children
  and an `onChange` that receives the usual event. Its list opens under the
  field on a wide screen and as a sheet from the bottom on a phone. A list of
  eight options or more gets a search box, and its sheet keeps the height it
  opened with while it is searched.
- **`PhoneControl`** is a phone number with its country: a button with the flag
  and the calling code, then the number as it is written inside that country.
  The list of countries is searched by name in Arabic and English and by code.

Both follow the keyboard (arrows, Home, End, Enter, Escape, typing to find) and
say what they are to a screen reader. Nothing here holds a text of its own:
labels are passed in by the application.

## Using it

```tsx
import { PhoneControl, SelectControl } from '@maq3ad/controls';

<SelectControl id={id} title="Month" labels={labels} value={month} onChange={(event) => setMonth(event.target.value)}>
  <option value="">All months</option>
  <option value="2026-12">December 2026</option>
</SelectControl>

<PhoneControl id={id} locale="ar" labels={phoneLabels} value={phone} onChange={setPhone} />
```

The value of a phone field is one text, the calling code and the number as it
was typed: `+966 050 123 4567`. `toE164` from `@maq3ad/controls/phone` turns it
into what is stored (`+966501234567`) or `null` when it cannot be a number;
`displayPhone` writes a stored number for reading. The box shows a whole number the
way its country writes it (`050 123 4567`) whenever nobody is typing in it, also
when the value came from an account (`+966 50 123 4567`).

A page that has no phone field need not load the phone field's code: import each control from
its own entry, `@maq3ad/controls/select` and `@maq3ad/controls/phone-field`, in separate
modules of the application.

An application that uses the package:

- lists it in its `package.json` (`"@maq3ad/controls": "workspace:*"`) and lets
  its bundler compile the TypeScript sources (for Next.js: `transpilePackages`);
- imports the styles below its own utilities, for example
  `@import "@maq3ad/controls/styles.css" layer(components);`
- gives the `--mqc-*` variables listed at the top of `src/styles.css` its own
  colours, and passes its own classes for the button and the number's box;
- copies `packages/controls` in its Dockerfile.

## How it works

- A real `<select>`, never shown, keeps the value of a `SelectControl`: forms,
  `FormData` and `onChange` handlers work as with the native element.
- The list under a field is a popover in the top layer, so it also shows above
  a dialog the field stands in. A browser without popovers gets the sheet.
- The numbering plans of all countries (`libphonenumber-js`) and the flags are
  loaded when a phone field needs them, not with the page. Until the plans are
  there a number is checked by its length alone, and only the mobiles of Saudi
  Arabia and Egypt are written the way the country does; the others follow when
  the plans arrive.

## Generated files

`src/*.generated.ts` come from `pnpm generate`: the calling codes from the
metadata of `libphonenumber-js`, the flags from `country-flag-icons`. Run it
after either package is updated. See `THIRD-PARTY-NOTICES.md` for their licence.

## Checks

```
pnpm lint && pnpm typecheck && pnpm test
```

The tests cover the rules (search, options, phone numbers). The controls
themselves are exercised by the browser tests of the applications.
