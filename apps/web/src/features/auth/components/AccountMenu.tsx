import { getDictionary, type Locale } from "@/i18n";
import { AccountMenuButton } from "./AccountMenuButton";

/** Slot in the header. Only the menu's own words travel with every page. */
export default async function AccountMenu({ locale }: { locale: Locale }) {
  const { auth } = await getDictionary(locale);
  return <AccountMenuButton t={auth.menu} />;
}
