import type { CSSProperties } from "react";

/**
 * Shows an SVG from /public/icons in the current text color, so one icon
 * file can be muted or highlighted (e.g. the active tab).
 */
export function MaskIcon({
  name,
  size,
  className = "",
}: {
  name: string;
  size: number;
  className?: string;
}) {
  const url = `url(/icons/${name}.svg)`;
  const style: CSSProperties = {
    width: size,
    height: size,
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: "contain",
    WebkitMaskSize: "contain",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
  };
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 bg-current ${className}`}
      style={style}
    />
  );
}
