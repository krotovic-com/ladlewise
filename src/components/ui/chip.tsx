import type { ButtonHTMLAttributes } from "react";

export type ChipVariant = "default" | "selected" | "warning";

const variants: Record<ChipVariant, string> = {
  default: "border-[1.5px] border-line bg-white text-ink",
  selected: "bg-ink text-white",
  warning: "bg-tomato-soft text-tomato",
};

export function chipClass(variant: ChipVariant = "default") {
  return `text-small inline-flex shrink-0 items-center rounded-full px-3.5 py-2 font-semibold whitespace-nowrap ${variants[variant]}`;
}

/** Filter chip / tag from the design. Warning = expiring soon. */
export function Chip({
  variant = "default",
  children,
}: {
  variant?: ChipVariant;
  children: React.ReactNode;
}) {
  return <span className={chipClass(variant)}>{children}</span>;
}

export function ChipButton({
  variant = "default",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ChipVariant }) {
  return (
    <button
      type={type}
      className={`${chipClass(variant)} ${className}`}
      {...props}
    />
  );
}
