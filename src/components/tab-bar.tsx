"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MaskIcon } from "@/components/ui/mask-icon";

export type Tab = {
  href: string;
  icon: string;
  label: string;
  /** Not built yet: shown, but not a link. */
  disabled?: boolean;
};

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Screens that show the bottom tab bar on phones; deeper screens hide it. */
const TAB_ROOTS = new Set([
  "/",
  "/inventory",
  "/recipes",
  "/recipes/cookbook",
  "/shopping",
  "/settings",
]);

/** Bottom navigation from the design: Domů, Zásoby, Recepty, Nákup, Nastavení. */
export function TabBar({
  tabs,
  label,
  soonLabel,
}: {
  tabs: Tab[];
  label: string;
  soonLabel: string;
}) {
  const pathname = usePathname();
  if (!TAB_ROOTS.has(pathname)) return null;
  return (
    <nav
      aria-label={label}
      className="border-line sticky bottom-0 z-10 flex border-t bg-white px-2 pt-2 pb-[max(24px,env(safe-area-inset-bottom))] md:hidden"
    >
      {tabs.map((tab) => {
        const active = isActive(pathname, tab.href);
        const content = (
          <>
            <span
              className={`flex rounded-full px-4 py-1 ${active ? "bg-basil-soft" : ""}`}
            >
              <MaskIcon name={tab.icon} size={22} />
            </span>
            <span className="text-caption font-medium">{tab.label}</span>
          </>
        );
        const className = `flex flex-1 flex-col items-center gap-1 ${
          active ? "text-basil" : "text-ink-muted"
        }`;
        return tab.disabled ? (
          <span
            key={tab.href}
            aria-disabled
            title={soonLabel}
            className={`${className} opacity-50`}
          >
            {content}
          </span>
        ) : (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={className}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
