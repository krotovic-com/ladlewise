"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChipButton, chipClass } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { useMediaQuery, WIDE } from "@/components/ui/use-media-query";
import { expiryLabel, isUseSoon } from "./expiry";
import { ItemIcon } from "./item-icon";
import { ItemPanel, ItemSheet } from "./item-sheet";
import type { InventoryRow, Location } from "./server/items";
import type { InventoryViewStrings } from "./strings";

const LOCATIONS: Location[] = ["fridge", "freezer", "pantry"];

function normalize(text: string) {
  return text
    .toLocaleLowerCase("cs")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

/** The "Zásoby" screen (Figma frame 05). */
export function InventoryView({
  items,
  today,
  lang,
  strings,
}: {
  items: InventoryRow[];
  today: string;
  lang: string;
  strings: InventoryViewStrings;
}) {
  const [filter, setFilter] = useState<Location | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const wide = useMediaQuery(WIDE);

  const counts = useMemo(() => {
    const c = { fridge: 0, freezer: 0, pantry: 0 };
    for (const item of items) c[item.location]++;
    return c;
  }, [items]);

  const visible = items.filter(
    (item) =>
      (!filter || item.location === filter) &&
      (!query || normalize(item.name).includes(normalize(query))),
  );
  const soon = visible.filter((item) => isUseSoon(item.expiresOn, today));
  const later = visible.filter((item) => !isUseSoon(item.expiresOn, today));

  const filterLabels: Record<Location, string> = {
    fridge: strings.filterFridge,
    freezer: strings.filterFreezer,
    pantry: strings.filterPantry,
  };

  const row = (item: InventoryRow, showLocation: boolean) => {
    const label = expiryLabel(item.expiresOn, today, lang, strings.expiry);
    const details = [
      item.quantity,
      showLocation ? strings.locations[item.location] : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={item.id} className="flex">
        <button
          type="button"
          onClick={() => setSelectedId(item.id)}
          aria-pressed={wide ? item.id === selectedId : undefined}
          className={`border-line flex w-full items-center gap-3 border-b py-3 text-left md:flex-wrap md:content-start md:gap-y-2.5 md:rounded-2xl md:border md:p-4 ${
            item.id === selectedId ? "md:border-basil md:bg-basil-soft/40" : ""
          }`}
        >
          <ItemIcon location={item.location} warning={!!label?.warning} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-body font-semibold">{item.name}</span>
            {details && (
              <span className="text-small text-ink-muted">{details}</span>
            )}
          </span>
          {label && (
            <span className="md:w-full md:pl-[52px]">
              {label.warning ? (
                <span className={chipClass("warning")}>{label.text}</span>
              ) : (
                <span className="text-small text-ink-muted font-semibold">
                  {label.text}
                </span>
              )}
            </span>
          )}
        </button>
      </li>
    );
  };

  const section = (
    title: string,
    list: InventoryRow[],
    showLocation: boolean,
  ) =>
    list.length > 0 && (
      <section className="flex flex-col gap-3.5" aria-label={title}>
        <h2 className="text-caption text-ink-muted font-medium uppercase">
          {title}
        </h2>
        <ul className="flex flex-col md:grid md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-3">
          {list.map((item) => row(item, showLocation))}
        </ul>
      </section>
    );

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <h1 className="font-display text-h1 xl:text-display flex-1 font-bold">
          {strings.title}
        </h1>
        <label className="border-line hidden h-12 w-[260px] items-center gap-2 rounded-md border px-3.5 md:flex xl:w-[300px]">
          <MaskIcon name="search" size={18} className="text-ink-muted" />
          <input
            type="search"
            aria-label={strings.search}
            placeholder={strings.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="text-body min-w-0 flex-1 outline-none"
          />
        </label>
        <Link
          href="/inventory/photo"
          className="text-body bg-turmeric text-ink hidden h-12 items-center gap-2 rounded-md px-5 font-semibold md:flex"
        >
          <MaskIcon name="camera" size={20} />
          {strings.add}
        </Link>
        <button
          type="button"
          aria-label={strings.search}
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen(!searchOpen);
            setQuery("");
          }}
          className="bg-cream flex rounded-full p-2.5 md:hidden"
        >
          <Image src="/icons/search.svg" alt="" width={20} height={20} />
        </button>
      </header>

      <div className="flex items-start gap-6 px-5 pt-2 pb-28 md:px-7 md:pb-7 xl:gap-7 xl:px-10 xl:pb-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3.5 md:gap-5">
          {searchOpen && !wide && (
            <input
              type="search"
              autoFocus
              aria-label={strings.search}
              placeholder={strings.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="text-body border-line h-12 rounded-md border px-3.5"
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-1 flex-wrap gap-2" role="group">
              <ChipButton
                variant={filter === null ? "selected" : "default"}
                aria-pressed={filter === null}
                onClick={() => setFilter(null)}
              >
                {strings.filterAll.replace("{count}", String(items.length))}
              </ChipButton>
              {LOCATIONS.map((location) => (
                <ChipButton
                  key={location}
                  variant={filter === location ? "selected" : "default"}
                  aria-pressed={filter === location}
                  onClick={() => setFilter(location)}
                >
                  {filterLabels[location].replace(
                    "{count}",
                    String(counts[location]),
                  )}
                </ChipButton>
              ))}
            </div>
            <Link
              href="/inventory/check"
              className="text-small text-basil hidden items-center gap-1.5 font-semibold md:flex"
            >
              <MaskIcon name="refresh" size={16} />
              {strings.check}
            </Link>
          </div>

          {items.length === 0 ? (
            <p className="text-body text-ink-muted">{strings.empty}</p>
          ) : visible.length === 0 ? (
            <p className="text-body text-ink-muted">{strings.noMatch}</p>
          ) : (
            <>
              {section(strings.useSoon, soon, true)}
              {filter
                ? section(strings.locations[filter], later, false)
                : LOCATIONS.map((location) =>
                    section(
                      strings.locations[location],
                      later.filter((item) => item.location === location),
                      false,
                    ),
                  )}
            </>
          )}
        </div>
        {wide && selected && (
          <ItemPanel
            item={selected}
            onClose={() => setSelectedId(null)}
            closeLabel={strings.close}
            today={today}
            lang={lang}
            strings={strings.sheet}
            locations={strings.locations}
            expiry={strings.expiry}
          />
        )}
      </div>

      <Link
        href="/inventory/photo"
        className="text-body bg-turmeric text-ink fixed right-5 bottom-[104px] z-20 flex items-center gap-2 rounded-full px-[18px] py-3.5 font-semibold shadow-[0px_6px_16px_0px_rgba(41,28,5,0.25)] md:hidden"
      >
        <MaskIcon name="camera" size={20} />
        {strings.add}
      </Link>

      <ItemSheet
        item={wide ? null : selected}
        onClose={() => setSelectedId(null)}
        today={today}
        lang={lang}
        strings={strings.sheet}
        locations={strings.locations}
        expiry={strings.expiry}
      />
    </>
  );
}
