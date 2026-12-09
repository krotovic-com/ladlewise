/** Up to two initials for an avatar, e.g. "Lukáš Krotovič" → "LK". */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("");
}
