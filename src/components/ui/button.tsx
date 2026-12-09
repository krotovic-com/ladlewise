import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "accent" | "ghost";

const variants: Record<Variant, string> = {
  // One primary (basil) button per screen.
  primary: "bg-basil text-white",
  secondary: "border-[1.5px] border-line bg-white text-ink",
  accent: "bg-turmeric text-ink",
  ghost: "bg-transparent text-basil",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

/** Classes of a Button, for links that look like one. */
export function buttonClass(variant: Variant = "primary", className = "") {
  return `text-body flex h-[52px] ${/(^|\s)w-/.test(className) ? "" : "w-full"} items-center justify-center rounded-md px-5 font-semibold transition-opacity disabled:opacity-60 ${variants[variant]} ${className}`;
}

/** Main action button from the design system (52px high, radius md). */
export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}
