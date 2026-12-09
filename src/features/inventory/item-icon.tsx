import { MaskIcon } from "@/components/ui/mask-icon";
import type { Location } from "./server/items";

const icons: Record<Location, string> = {
  fridge: "fridge",
  freezer: "fridge",
  pantry: "jar",
};

/** Location icon in a rounded box; tomato when the item expires soon. */
export function ItemIcon({
  location,
  warning,
  size = "md",
}: {
  location: Location;
  warning: boolean;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-12" : "size-10";
  const icon = size === "lg" ? 24 : 20;
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-xl ${box} ${
        warning ? "bg-tomato-soft text-tomato" : "bg-cream text-ink"
      }`}
    >
      <MaskIcon name={icons[location]} size={icon} />
    </span>
  );
}
