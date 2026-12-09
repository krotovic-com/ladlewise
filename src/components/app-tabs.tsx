import { initials } from "@/features/account/initials";
import { householdSummary } from "@/features/settings/queries";
import { getCurrentUser } from "@/lib/auth";
import { pluralCategory } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";
import { SideNav } from "./side-nav";
import { TabBar, type Tab } from "./tab-bar";

const membersKey = {
  one: "ui.settings.members.one",
  few: "ui.settings.members.few",
  other: "ui.settings.members.other",
} as const;

async function navTabs(): Promise<Tab[]> {
  const t = await getT();
  return [
    { href: "/", icon: "home", label: t("ui.nav.home") },
    { href: "/inventory", icon: "box", label: t("ui.nav.inventory") },
    { href: "/recipes", icon: "book", label: t("ui.nav.recipes") },
    { href: "/shopping", icon: "cart", label: t("ui.nav.shopping") },
    { href: "/settings", icon: "settings", label: t("ui.nav.settings") },
  ];
}

/** The bottom tab bar (phones) with translated labels. Render inside <Suspense>. */
export async function AppTabs() {
  const t = await getT();
  return (
    <TabBar
      label={t("ui.nav.label")}
      soonLabel={t("ui.nav.soon")}
      tabs={await navTabs()}
    />
  );
}

/** The nav rail (tablets) or sidebar (desktops). Render inside <Suspense>. */
export async function AppSideNav() {
  const [t, user, tabs] = await Promise.all([
    getT(),
    getCurrentUser(),
    navTabs(),
  ]);
  const household = user?.householdId
    ? await householdSummary(user.householdId)
    : null;
  return (
    <SideNav
      label={t("ui.nav.label")}
      tabs={tabs}
      capture={{ href: "/inventory/photo", label: t("ui.home.capture.action") }}
      user={
        user && {
          initials: initials(user.name),
          name: user.name,
          detail: household
            ? t(membersKey[pluralCategory(household.members, currentLang())], {
                household: household.name,
                count: household.members,
              })
            : undefined,
        }
      }
    />
  );
}
