import Image from "next/image";
import Link from "next/link";

/** Screen header: optional round back button and an H1 title. */
export function PageHeader({
  title,
  backHref,
  backLabel,
}: {
  title: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="flex min-h-14 items-center gap-3 px-5 py-2">
      {backHref && (
        <Link
          href={backHref}
          aria-label={backLabel}
          className="bg-cream flex shrink-0 rounded-full p-2"
        >
          <Image src="/icons/back.svg" alt="" width={20} height={20} />
        </Link>
      )}
      <h1 className="font-display text-h1 min-w-0 flex-1 font-bold">{title}</h1>
    </header>
  );
}
