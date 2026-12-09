import Image from "next/image";

const sizes = {
  sm: { box: "size-6 rounded-xl", icon: 14 },
  md: { box: "size-9 rounded-xl", icon: 18 },
  lg: { box: "size-10 rounded-xl", icon: 20 },
} as const;

/** A cream square with an icon, used in settings rows and cards. */
export function IconBox({
  icon,
  size = "lg",
}: {
  icon: string;
  size?: keyof typeof sizes;
}) {
  const { box, icon: px } = sizes[size];
  return (
    <span
      aria-hidden
      className={`bg-cream flex shrink-0 items-center justify-center ${box}`}
    >
      <Image src={`/icons/${icon}.svg`} alt="" width={px} height={px} />
    </span>
  );
}
