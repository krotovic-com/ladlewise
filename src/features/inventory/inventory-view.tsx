"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChipButton, chipClass } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { expiryLabel, isUseSoon } from "./expiry";
import { ItemIcon } from "./item-icon";
import { ItemSheet } from "./item-sheet";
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
      <li key={item.id}>
        <button
          type="button"
          onClick={() => setSelectedId(item.id)}
          className="border-line flex w-full items-center gap-3 border-b py-3 text-left"
        >
          <ItemIcon location={item.location} warning={!!label?.warning} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-body font-semibold">{item.name}</span>
            {details && (
              <span className="text-small text-ink-muted">{details}</span>
            )}
          </span>
          {label &&
            (label.warning ? (
              <span className={chipClass("warning")}>{label.text}</span>
            ) : (
              <span className="text-small text-ink-muted font-semibold">
                {label.text}
              </span>
            ))}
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
        <ul className="flex flex-col">
          {list.map((item) => row(item, showLocation))}
        </ul>
      </section>
    );

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2">
        <h1 className="font-display text-h1 flex-1 font-bold">
          {strings.title}
        </h1>
        <button
          type="button"
          aria-label={strings.search}
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen(!searchOpen);
            setQuery("");
          }}
          className="bg-cream flex rounded-full p-2.5"
        >
          <Image src="/icons/search.svg" alt="" width={20} height={20} />
        </button>
      </header>

      <div className="flex flex-col gap-3.5 px-5 pt-2 pb-28">
        {searchOpen && (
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

        <div className="flex flex-wrap gap-2" role="group">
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

      <Link
        href="/inventory/photo"
        className="text-body bg-turmeric text-ink fixed right-5 bottom-[104px] z-20 flex items-center gap-2 rounded-full px-[18px] py-3.5 font-semibold shadow-[0px_6px_16px_0px_rgba(41,28,5,0.25)]"
      >
        <MaskIcon name="camera" size={20} />
        {strings.add}
      </Link>

      <ItemSheet
        item={selected}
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
