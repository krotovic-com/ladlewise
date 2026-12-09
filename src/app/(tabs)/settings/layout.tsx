import { Suspense } from "react";
import { SettingsMenu } from "@/features/settings/settings-menu";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

async function Menu() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const household = user.householdId != null;
  return (
    <SettingsMenu
      label={t("ui.settings.menu")}
      items={[
        { href: "/settings", icon: "user", label: t("ui.settings.profile") },
        ...(household
          ? [
              {
                href: "/settings/ai",
                icon: "sparkle",
                label: t("ui.settings.ai.title"),
              },
            ]
          : []),
        {
          href: "/settings/taste",
          icon: "star",
          label: t("ui.settings.taste.title"),
        },
        ...(household
          ? [
              {
                href: "/settings/equipment",
                icon: "oven",
                label: t("ui.settings.equipment.title"),
              },
              {
                href: "/settings/household",
                icon: "user",
                label: t("ui.settings.household.title"),
              },
            ]
          : []),
      ]}
    />
  );
}

/** Settings pages: a section menu on the left from tablets up. */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <Suspense>
        <Menu />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
