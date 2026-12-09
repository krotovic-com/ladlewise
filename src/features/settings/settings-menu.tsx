"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MaskIcon } from "@/components/ui/mask-icon";

export type SettingsMenuItem = { href: string; icon: string; label: string };

/**
 * The settings menu on tablets and desktops (Figma frames 18 to 21): the
 * sections on the left, the open one on the right. Phones use the hub page.
 */
export function SettingsMenu({
  label,
  items,
}: {
  label: string;
  items: SettingsMenuItem[];
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="sticky top-0 hidden w-[220px] shrink-0 flex-col gap-1 self-start pt-7 pl-7 md:flex xl:w-[290px] xl:pt-8 xl:pl-10"
    >
      {items.map((item) => {
        const active =
          item.href === "/settings"
            ? pathname === "/settings"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`text-body flex items-center gap-2.5 rounded-xl px-3 py-2.5 ${
              active ? "bg-cream text-basil font-semibold" : "text-ink"
            }`}
          >
            <MaskIcon
              name={item.icon}
              size={18}
              className={active ? "" : "text-ink-muted"}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
