import Image from "next/image";
import Link from "next/link";

const backClass = "flex shrink-0 rounded-full bg-cream p-2";

/**
 * Screen header: optional round back button (a link, or a button with
 * `onBack` inside client components), an optional eyebrow and an H1.
 */
export function PageHeader({
  title,
  eyebrow,
  backHref,
  onBack,
  backLabel,
  phoneBackOnly = false,
}: {
  title: string;
  eyebrow?: string;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Hide the back button from tablets up (e.g. next to the settings menu). */
  phoneBackOnly?: boolean;
}) {
  const back = phoneBackOnly ? `${backClass} md:hidden` : backClass;
  const icon = <Image src="/icons/back.svg" alt="" width={20} height={20} />;
  return (
    <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
      {onBack ? (
        <button
          type="button"
          aria-label={backLabel}
          onClick={onBack}
          className={back}
        >
          {icon}
        </button>
      ) : (
        backHref && (
          <Link href={backHref} aria-label={backLabel} className={back}>
            {icon}
          </Link>
        )
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {eyebrow && (
          <p className="text-caption text-ink-muted font-medium">{eyebrow}</p>
        )}
        <h1 className="font-display text-h1 xl:text-display font-bold">
          {title}
        </h1>
      </div>
    </header>
  );
}
