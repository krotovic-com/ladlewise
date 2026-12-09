import Image from "next/image";
import Link from "next/link";
import { IconBox } from "./icon-box";

/** A settings hub row: icon, title, summary and a chevron. */
export function SettingsRow({
  href,
  icon,
  title,
  summary,
}: {
  href: string;
  icon: string;
  title: string;
  summary: string;
}) {
  return (
    <Link
      href={href}
      className="border-line flex items-center gap-3 border-b py-3"
    >
      <IconBox icon={icon} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold">{title}</span>
        <span className="text-small text-ink-muted">{summary}</span>
      </span>
      <Image src="/icons/chev.svg" alt="" width={18} height={18} />
    </Link>
  );
}
