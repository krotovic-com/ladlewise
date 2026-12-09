"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MaskIcon } from "@/components/ui/mask-icon";
import { isActive, type Tab } from "./tab-bar";

export type SideNavUser = { initials: string; name: string; detail?: string };

/**
 * Navigation for wider screens (Figma "Nav rail" and "Sidebar"): an icon
 * rail on tablets (md) and a full sidebar with labels on desktops (xl).
 * Phones use the bottom TabBar instead.
 */
export function SideNav({
  tabs,
  label,
  capture,
  user,
}: {
  tabs: Tab[];
  label: string;
  capture: { href: string; label: string };
  user: SideNavUser | null;
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="bg-cream border-line sticky top-0 hidden h-dvh w-24 shrink-0 flex-col items-center gap-2.5 border-r py-7 md:flex xl:w-62 xl:items-stretch xl:gap-2 xl:px-4 xl:py-6"
    >
      <Link
        href="/"
        className="flex items-center gap-2.5 xl:px-2"
        aria-label="Ladlewise"
      >
        <Image src="/brand/logo-mark.svg" alt="" width={40} height={40} />
        <span className="font-display text-h2 hidden font-semibold xl:inline">
          Ladlewise
        </span>
      </Link>

      <Link
        href={capture.href}
        className="bg-turmeric text-body hidden items-center gap-2.5 rounded-md px-4 py-3 font-semibold xl:mt-2 xl:flex"
      >
        <MaskIcon name="camera" size={20} />
        {capture.label}
      </Link>

      <ul className="mt-3.5 flex flex-col gap-2.5 xl:mt-3 xl:gap-1">
        {tabs.map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex w-[58px] flex-col items-center gap-1 py-1.5 xl:w-full xl:flex-row xl:gap-3 xl:rounded-xl xl:border xl:px-3 xl:py-2.5 ${
                  active
                    ? "text-basil xl:border-line xl:bg-white"
                    : "text-ink-muted xl:text-ink xl:border-transparent"
                }`}
              >
                <span
                  className={`flex rounded-full px-[18px] py-1.5 xl:p-0 ${
                    active ? "bg-basil-soft xl:bg-transparent" : ""
                  }`}
                >
                  <MaskIcon name={tab.icon} size={22} />
                </span>
                <span
                  className={`text-caption xl:text-body font-medium ${active ? "xl:font-semibold" : ""}`}
                >
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="flex-1" />

      <Link
        href={capture.href}
        aria-label={capture.label}
        className="bg-turmeric flex size-14 items-center justify-center rounded-[18px] xl:hidden"
      >
        <MaskIcon name="camera" size={24} />
      </Link>

      {user && (
        <Link
          href="/settings"
          className="hidden items-center gap-2.5 rounded-md bg-white px-3 py-2.5 xl:flex"
        >
          <span
            aria-hidden
            className="bg-turmeric text-small flex size-8 shrink-0 items-center justify-center rounded-full font-semibold"
          >
            {user.initials}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-small truncate font-semibold">
              {user.name}
            </span>
            {user.detail && (
              <span className="text-caption text-ink-muted truncate">
                {user.detail}
              </span>
            )}
          </span>
        </Link>
      )}
    </nav>
  );
}
