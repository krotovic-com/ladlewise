import { getT } from "@/lib/i18n/server";
import { TabBar } from "./tab-bar";

/** The tab bar with translated labels. Render inside <Suspense>. */
export async function AppTabs() {
  const t = await getT();
  return (
    <TabBar
      label={t("ui.nav.label")}
      soonLabel={t("ui.nav.soon")}
      tabs={[
        { href: "/", icon: "home", label: t("ui.nav.home") },
        {
          href: "/inventory",
          icon: "box",
          label: t("ui.nav.inventory"),
          disabled: true,
        },
        {
          href: "/recipes",
          icon: "book",
          label: t("ui.nav.recipes"),
          disabled: true,
        },
        {
          href: "/shopping",
          icon: "cart",
          label: t("ui.nav.shopping"),
          disabled: true,
        },
        { href: "/settings", icon: "settings", label: t("ui.nav.settings") },
      ]}
    />
  );
}
